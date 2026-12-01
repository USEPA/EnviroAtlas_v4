import FeatureLayer from "@arcgis/core/layers/FeatureLayer";
import TileLayer from "@arcgis/core/layers/TileLayer"
import Color from "@arcgis/core/Color";
import PopupTemplate from "@arcgis/core/PopupTemplate";
import ImageryLayer from "@arcgis/core/layers/ImageryLayer";
import MapImageLayer from "@arcgis/core/layers/MapImageLayer";
import RasterFunction from "@arcgis/core/layers/support/RasterFunction";
import RasterStretchRenderer from "@arcgis/core/renderers/RasterStretchRenderer.js";
import MultipartColorRamp from "@arcgis/core/rest/support/MultipartColorRamp";
import AlgorithmicColorRamp from "@arcgis/core/rest/support/AlgorithmicColorRamp";
import MosaicRule from "@arcgis/core/layers/support/MosaicRule";
import Query from "@arcgis/core/rest/support/Query";

import { addAlertMessage } from 'src/shared/addLayers.ts';

export let view;

export function logToGa(name, parameters = {}) {
    if (!window.gtag) return;

    gtag('event', name, {
        ...parameters,
    });
}

/**
 * @param {Array<string | number[]>} palette
 * @returns {MultipartColorRamp}
 */
export function createMultipartColorRamp(palette) {
    if (!Array.isArray(palette)) {
        throw new TypeError(`Color palette must be an array.`);
    }

    const colors = palette.map((color, index) => {
        const parsedColor = typeof color === "string" ? Color.fromString(color) : new Color(color);
        if (!parsedColor) {
            throw new Error(`Invalid color at index ${index} in palette.`);
        }
        return parsedColor;
    });

    const colorRamps = colors.slice(0, -1).map((fromColor, index) => (
        new AlgorithmicColorRamp({ fromColor, toColor: colors[index + 1] })
    ));

    return new MultipartColorRamp({ colorRamps });
}

export async function fetchData(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    return data
  } catch (error) {
    console.error('Error fetching data:', error);
  }
}

// When Add to Map button is clicked, get object from the mapping config
export function getEALayerObject(id) {
    // use api to fetch layer object
    let layerParams = {
        //TODO: where did type go?
        //TODO: test out using code like, select = JSON.stringify( {layerID:1,name:1,etc etc} )
        select: encodeURIComponent(`{"layerID":1,"name":1,"lyrNum":1,"popup":1,"renderer":1,"type":1,"url":1,"serviceType":1,"sourceType":1}`)
    }
    let lObj = getEaData(`/ea/api/layers/${id}`, layerParams)
    return lObj
}

// Generic ea api call function
export async function getEaData(url, params) {
    //TODO: check if params is string or object
    //TODO: if object, JSON.stringify
    let paramText = '';
    for (const [key] of Object.entries(params)) {
        paramText += `${key}=${params[key]}&`
    }
    let constructedUrl = `${url}?${paramText.slice(0, -1)}`;
    try {
        let res = await fetch(constructedUrl);
        return await res.json()
    } catch (e) {
        console.error("Error fetching data: ", e)
    }
};

export function addLayer(lObj, view, index) {
    // Look for the layer already in the view
    if (isLayerUrlInMap(lObj.url, view)) {
        if (isLayerTitleInMap(lObj.name, view)) {
            console.log("Layer is already in map!")
            return 
        }
    }
    console.log(lObj);
    if (isFeatureService(lObj.url)) {
        addFeatureLayer(lObj, view)
    }
    if (isMapService(lObj.url)) {
        addMapService(lObj, view)
    }
    if (lObj.tileLink === 'yes') {
        addTileLayer(lObj, view)
    }
    if (isImageService(lObj.url)) {
        if (lObj.renderer) {
            if (lObj.renderer.includes("cmaq")) {
                const selections = JSON.parse(lObj.renderer.slice(lObj.renderer.indexOf(",") + 1));
                return loadCMAQ(selections, view)
            }
            if (lObj.renderer.includes("raster-stretch")) {
                let paletteName = lObj.renderer.split(", ")[1];
                const palettes = {
                    AKTemps: [ //Alaska
                        "rgba(54, 75, 154, 1)",
                        "rgba(68, 110, 175, 1)",
                        "rgba(78, 127, 185, 1)",
                        "rgba(119, 174, 209, 1)",
                        "rgba(196, 228, 236,1)",
                        "rgba(237, 232, 191,1)",
                        "rgba(252, 219, 143,1)",
                        "rgba(253, 192, 114,1)"
                    ],
                    CONUSTemps: [
                        "rgba(68, 110, 175, 1)",
                        "rgba(78, 127, 185, 1)",
                        "rgba(119, 174, 209, 1)",
                        "rgba(196, 228, 236,1)",
                        "rgba(237, 232, 191,1)",
                        "rgba(252, 219, 143,1)",
                        "rgba(253, 192, 114,1)",
                        "rgba(223, 68, 48,1)",
                        "rgba(165, 0, 38,1)"
                    ],
                    Temps: [
                        "rgba(237, 232, 191,1)",
                        "rgba(252, 219, 143,1)",
                        "rgba(253, 192, 114,1)",
                        "rgba(242, 116, 70,1)",
                        "rgba(223, 68, 48,1)",
                        "rgba(165, 0, 38,1)"
                    ],
                    Precip: [
                        "rgba(185, 231, 248, 1)",
                        "rgba(79, 208, 252, 1)",
                        "rgba(0, 127, 216, 1)",
                        "rgba(0, 42, 164, 1)",
                        "rgba(0, 0, 139,1)",
                        "rgba(238, 216, 234,1)",
                        "rgba(175, 21, 137,1)",
                        "rgba(102, 25, 138, 1)"
                    ]
                };
                const palette = palettes[paletteName];
                const colorRamp = createMultipartColorRamp(palette);
                let stretchRenderer = new RasterStretchRenderer({
                    colorRamp, stretchType: "percent-clip", useGamma: true, gamma: 1 
                })
                
                addImageryLayer(lObj, view, null, index, stretchRenderer)
            } else {
                console.log('render this!')
                let rfRule = new RasterFunction({
                    functionName: lObj.renderer
                })
                addImageryLayer(lObj, view, rfRule, index, null)
            }
        } else {
            addImageryLayer(lObj, view, null, index, null)
        }
    }
};


/** 
 * Boolean test for Feature service type
 * @param {string} url
 * @return {boolean} Is the url a Feature?
 */
export function isFeatureService(url) {
    return url.substring(url.lastIndexOf('/') + 1) === 'FeatureServer'
};

/** 
 * Boolean test for Map service type
 * @param {string} url
 * @return {boolean} Is the url a Map Service?
 */
export function isMapService(url) {
    return url.substring(url.lastIndexOf('/') + 1) === 'MapServer'
};

/** 
 * Boolean test for Image service type
 * @param {string} url
 * @return {boolean} Is the url an Image Service?
 */
export function isImageService(url) {
    return url.substring(url.lastIndexOf('/') + 1) === 'ImageServer'
};

/**
 * Boolean test for object with undefined values
 * @param {Object} obj
 * @return {boolean} Does object have undefined value?
 */
export function hasValueUndefined(obj) {
    return Object.values(obj).some(value => value.value === undefined)
};

/** 
 * Returns largest absolute value of two numbers
 * @param {number} num1
 * @param {number} num2
 * @returns {number} largest absolute value of num1, num2
*/
export function largestAbsVal(num1, num2) {
    return Math.max(Math.abs(num1), Math.abs(num2))
};

export function isLayerUrlInMap(url, view) {
    const foundLayer = view.map.allLayers.find(function(lyr) {
        // TODO: For RFTs, the url may be the same, but the viz will be different, 
        // so will need to update this helper function
        return lyr.url === url
    });
    return foundLayer
};

export function isLayerTitleInMap(title, view) {
    const foundLayer = view.map.allLayers.find(function(lyr) {
        return lyr.title === title
    });
    return foundLayer
};

export function findLayersByTitle(view, title) {
    let ind;
    const foundLayers = view.map.allLayers.findIndex(function(lyr, index) {
        if (lyr.title && lyr.title.includes(title)) {
            //return index
            if (ind === undefined || index < ind) {
                ind = index;
            }
            return index
        }
    });
    return ind
}

/**
 * Remove the layer(s) from map based on the title.
 * @param {string} lyrName 
 * @param {object} view 
 * @param {boolean} isUncheckNeeded optional param to uncheck the layer from the data catalog  
 */
export function removeLayer(lyrName, view, isUncheckNeeded = false) {
    const foundLyr = view.map.allLayers.filter(function(layer) {
        return layer.title === lyrName;
    });
    if (foundLyr.length > 0) {
        view.view?.closePopup?.();
        foundLyr.forEach((lyr) => {
            view.map.remove(lyr);
        });
    }
    if (isUncheckNeeded) {
        document.querySelector(`calcite-checkbox[name="${lyrName}"]`)?.removeAttribute("checked");
    }
};
 
export function removeAllLayers(view) {
    console.log(view.view.layerViews)
    let layerViews = view.view.layerViews.items;
    for (const i in layerViews) {
        let layerName = layerViews[i].layer.title;
        console.log(layerName)
        if (layerName?.includes("Summarize My Area Indicator")) {
            //TODO: uncheck all the checkboxes in a certain panel?
        } else {
            removeLayer(layerName, view, true)
        }
    }
    //document.querySelector(`calcite-checkbox[name="${x.layer.title}"]`).removeAttribute("checked");
    //view.map.removeAll();
}
 
export function addMapService(lObj, view) {
    const url = lObj.url;
    // feature server URL
    var copiedLayer = new MapImageLayer({
        url,
        title: lObj.name
    });

    // catch error on instantiating the new Feature Layer
    copiedLayer.when(function () {
        // if it has a popup property, build the popup template
        if (lObj.popup != null) {
            copiedLayer.popupTemplate = buildFSPopupTemp(lObj);
        }
    }, function (error) {
        // This function will execute if the promise is rejected due to an error
        // This is a workaround not having serviceType='dynamic' from API
        // TODO: Update serviceType with data in DB
        if (error.message === 'Source type "Raster Layer" is not supported') {
            console.log('this is a dynamic map service')
            view.map.remove(copiedLayer);
            let miLyr = new MapImageLayer({
                url: lObj.url,
                title: lObj.name,
                sublayers: [{
                    id: 0,
                    title: lObj.name
                }]
            });
            view.map.add(miLyr);
        }
    });

    setupErrorHandling(copiedLayer);

    view.map.add(copiedLayer);
};

export function addFeatureLayer(lObj, view) {
    const url = Object.hasOwn(lObj, 'lyrNum') ? `${lObj.url}/${~~lObj.lyrNum}` : lObj.url;
    // feature server URL
    var copiedLayer = new FeatureLayer({
        url,
        title: lObj.name,
        //opacity: 0.6,
    });

    if (lObj.renderer === "simpleFill") {
        let simpleFill = {
            type: "simple",  // autocasts as new SimpleRenderer()
            symbol: {
                type: "simple-fill",  // autocasts as new SimpleFillSymbol()
                //color: [ 255, 128, 0, 0.5 ],
                outline: {  // autocasts as new SimpleLineSymbol()
                    width: 1,
                    color: "white"
                }
            }
        };
        copiedLayer.renderer = simpleFill
    }

    // catch error on instantiating the new Feature Layer
    copiedLayer.when(function () {
        // if it has a popup property, build the popup template
        if (lObj.popup != null) {
            copiedLayer.popupTemplate = buildFSPopupTemp(lObj);
        }
    }, function (error) {
        // This function will execute if the promise is rejected due to an error
        // This is a workaround not having serviceType='dynamic' from API
        // TODO: Update serviceType with data in DB
        if (error.message === 'Source type "Raster Layer" is not supported') {
            console.log('this is a dynamic map service')
            view.map.remove(copiedLayer);
            let miLyr = new MapImageLayer({
                url: lObj.url,
                title: lObj.name,
                sublayers: [{
                    id: 0,
                    title: lObj.name
                }]
            });
            view.map.add(miLyr);
        }
    });

    setupErrorHandling(copiedLayer);

    view.map.add(copiedLayer);
};

async function getRastMinMax(imageUrl) {
    const response = await fetch(`${imageUrl}?f=json`);
    const data = await response.json();
    
    // Access statistics from the service metadata
    const maxVal = data.maxValues[0]
    const minVal = data.minValues[0]
    if (maxVal && minVal) {
        return {
            min: minVal,
            max: maxVal
        };
    }
    throw new Error("Statistics not found in service metadata");
}

//TODO: options object?
export async function addImageryLayer(lObj, view, rfRule, index, strRenderer) {
    console.log(lObj)
    let iLyr = new ImageryLayer({
        url: lObj.url,
        format: "lerc", // for possible client side rendering or pixelfilter
        popupEnabled: true,
    });
 
    if (lObj.lyrNum && Number.isInteger(lObj.lyrNum)) {
        let mosaicRule = new MosaicRule({
            "ascending":true,
            "lockRasterIds":[lObj.lyrNum],
            "method":"lock-raster",
            "operation":"first",
        });
        iLyr.mosaicRule = mosaicRule;
    }
 
    if (lObj.name) {
        iLyr.title = lObj.name
        if (!lObj.popup) {
            iLyr.popupTemplate = { content: '<b>' + lObj.name + '</b><br/>' + "{Raster.ServicePixelValue.Raw}" }
        } else if (lObj.popup) {
            iLyr.popupTemplate = buildFSPopupTemp(lObj)
        } 
    } else {
        iLyr.popupTemplate = { content: "{Raster.ServicePixelValue.Raw}" }
    }
    if (rfRule) {
        iLyr.rasterFunction = rfRule
    }
    if (strRenderer) { 
        const minmax = await getRastMinMax(lObj.url);
        strRenderer.customStatistics = [minmax];
        iLyr.renderer = strRenderer;
        iLyr.rasterFunction = "None";
    }
    view.map.add(iLyr, index);
    view.whenLayerView(iLyr).then((layerView) => {
        layerView.highlightOptions = {
            color: [0,0,0,0],
            haloOpacity: 0, 
            fillOpacity: 0
        }
    })
    return iLyr
};

export async function loadCMAQ(selections, view) {
    let url;
    let units;
    let decimals;
    let legendDecimals;
    let format;
    console.log(selections)
    let variableSelect = selections['Variable'].d;
    switch (variableSelect) {
        case "TOTDEP_N":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_TOTDEP_N_3_Year_Averages_2005_to_2019/ImageServer";
            units = "kg/ha/year";
            decimals = 2;
            legendDecimals = 3;
            format = "lerc";
            break
        case "TOTDEP_S":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_TOTDEP_S_3_Year_Averages_2005_to_2019/ImageServer";
            units = "kg/ha/year";
            decimals = 2;
            legendDecimals = 3;
            format = "lerc";
            break
        case "O3":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_Ozone_3_Year_Averages_2005_to_2019/ImageServer";
            units = "ppm";
            decimals = 3
            legendDecimals = 3;
            format = "jpgpng";
            break
        case "PM10":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_PM10_3_Year_Averages_2005_to_2019/ImageServer";
            units = "µg/m3";
            decimals = 2;
            legendDecimals = 2;
            format = "lerc";
            break
        case "PM25":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_PM25_3_Year_Averages_2005_to_2019/ImageServer";
            units = "µg/m3";
            decimals = 2;
            legendDecimals = 2;
            format = "lerc";
            break
        case "SO2":
            url = "https://enviroatlas.epa.gov/arcgis/rest/services/Rasters/CMAQ_SO2_3_Year_Averages_2005_to_2019/ImageServer";
            units = "ppbv";
            decimals = 2;
            legendDecimals = 2;
            format = "lerc";
            break
    }
    let selectedTitle = "3-Year Average " + selections['Variable'].label + " (" + units + ") for " + selections['Season'].label + ", " + selections['Period'].label;
    let drawCheck = isLayerTitleInMap(selectedTitle, view);
    if (drawCheck) {
        addAlertMessage('', 'This layer is already in the map: ' + selectedTitle, 'warning', 'Layer is already in the map');
    } else {
        const layer = new ImageryLayer({
            url,
            format: format,
            title: selectedTitle,
            popupTemplate: {
                fieldInfos: [
                    {
                        fieldName: "Raster.ServicePixelValue.Raw",
                        format: {
                            places: decimals,
                            digitSeparator: true,
                        },
                    },
                ],
                content: `<b> ${selectedTitle} </b><br/> {Raster.ServicePixelValue.Raw} ${units}`
            },
        });
    
        //get stats on the image slice by finding OBJECTID of the single raster
        const idQuery = new Query({
            where: `Seasons=${selections['Season'].d} AND Year=${selections['Period'].d}`
        })
        const minmax = await layer.queryObjectIds(idQuery).then((imageLyr) => {
            let imageId = imageLyr[0]
            console.log(imageId)
            let infoUrl = url + `/${imageId}/info?f=json`
            return fetchData(infoUrl)
        }).then(sliceInfo => {
            let minmax = sliceInfo.statistics[0].slice(0,2)
            return minmax
        })

        const imageId = await layer.queryObjectIds(idQuery).then((imageLyr) => {
            let imageId = imageLyr[0]
            return imageId
        })

        let mosaicRule = new MosaicRule({
            "ascending":true,
            "lockRasterIds":[imageId],
            "method":"lock-raster",
            "operation":"first",
        });
        layer.mosaicRule = mosaicRule;
        //TODO: streamline this with utilities
        let paletteName = selections['Variable'].d
        const palettes = {
            TOTDEP_N: [
                "rgba(254, 229, 217, 1)", 
                "rgba(252, 174, 145, 1)", 
                "rgba(251, 106, 74, 1)", 
                "rgba(222, 45, 38, 1)", 
                "rgba(165, 15, 21, 1)"
            ],
            TOTDEP_S: [
                "rgba(255, 215, 190, 1)",
                "rgba(204, 163, 145, 1)",
                "rgba(153, 111, 99, 1)",
                "rgba(109, 80, 72, 1)",
                "rgba(64, 49, 45, 1)"
            ],
            O3: [
                "rgba(247, 251, 255, 1)", 
                "rgba(222, 235, 247, 1)", 
                "rgba(198, 219, 239, 1)", 
                "rgba(158, 202, 225, 1)", 
                "rgba(107, 174, 214, 1)", 
                "rgba(66, 146, 198, 1)", 
                "rgba(33, 113, 181, 1)", 
                "rgba(8, 69, 148, 1)"
            ],
            SO2: [
                "rgba(255, 255, 204, 1)",
                "rgba(217, 240, 163, 1)",
                "rgba(173, 221, 142, 1)",
                "rgba(120, 198, 121, 1)",
                "rgba(65, 171, 93, 1)",
                "rgba(35, 132, 67, 1)",
                "rgba(0, 90, 50, 1)"
            ],
            PM25: [
                "rgba(241, 238, 246, 1)",
                "rgba(212, 185, 218, 1)",
                "rgba(201, 148, 199, 1)",
                "rgba(223, 101, 176, 1)",
                "rgba(231, 41, 138, 1)",
                "rgba(206, 18, 86, 1)",
                "rgba(145, 0, 63, 1)"
            ],
            PM10: [
                "rgba(252, 251, 253, 1)", 
                "rgba(188, 189, 220, 1)", 
                "rgba(128, 125, 186, 1)", 
                "rgba(105, 12, 194, 1)",
                "rgba(86, 8, 168, 1)",
                "rgba(67, 4, 141, 1)", 
            ]

        };
        const palette = palettes[paletteName];
        const colorRamp = createMultipartColorRamp(palette);
        let stretchRenderer = new RasterStretchRenderer({
            colorRamp, 
            stretchType: "percent-clip", 
            useGamma: true, 
            gamma: 1
        })

        // Round the stats for SO2, PM25, PM10 to 2 decimals
        stretchRenderer.customStatistics = [{
            min: minmax[0].toFixed(legendDecimals),
            max: minmax[1].toFixed(legendDecimals)
        }];
        layer.renderer = stretchRenderer;
        layer.rasterFunction = "None";
            
        view.map.add(layer)
        view.whenLayerView(layer).then((layerView) => {
            const multidimInfo = layer.multidimensionalInfo;
                layerView.highlightOptions = {
                color: [0,0,0,0],
                haloOpacity: 0, 
                fillOpacity: 0
            }
        });
    }
}

export function addTileLayer(lObj, view) {
    // Scale for block group vs huc12 layers
    let mxScale = lObj.sourceType == "cbg" ? 577790 : 4622324;
    let tLyr = new TileLayer({
        title: lObj.name,
        url: lObj.tileURL,
        legendEnabled: false, // hide from legend not honored in layer list...
        //opacity: 0.6,
        // TODO: revist scale level...seems like cacheNatLevel isn't synced with the feature layer scales.
        maxScale: mxScale
    });
    tLyr.listMode = "hide"; // hide from layer list...or "hide-children"
    //console.log(view.zoom);
    view.map.add(tLyr);
};

// TODO: error catching / email broken layers
export function setupErrorHandling(errorObj) {
    errorObj.on("layerview-create-error", function (evt) {
        console.error("Failed to create layer: ", errorObj.title, ". Error is: ", evt.error.message, ". Details: ", evt.error.details);
        // TODO: alert messaging
    });
};

// TODO: build popup template without the DB popup json object? 
export function buildFSPopupTemp(lObj) {
    let pTemplate;
    // Add popup title data to the front of fieldInfos array
    if (lObj.popup.title) {
        let popupTitle = lObj.popup.title?.split(":");
        popupTitle[1] = popupTitle[1]?.replace('{', '').replace('}', '').trim();
        lObj.popup.fieldInfos.unshift({
            fieldName: popupTitle[1],
            label: popupTitle[0],
            visible: true
        });
    }
    // Instantiate popup template
    if (lObj.popup.fieldInfos != null) {
 
        //TODO: add if else for when lObj.popup.content
        pTemplate = new PopupTemplate({
            //title: lObj.name,
            overwriteActions: true,
            content: [
                {
                    type: 'text',
                    text: '<b>' + lObj.name + '</b>'
                },
                {
                    type: 'fields',
                    fieldInfos: lObj.popup.fieldInfos
                }]
        });
        return pTemplate
    }
}

/** 
 * Expand or collapse the topic headers in the data catalog.
 * @param {boolean} expand - default is true
 */
export function expandTopics(expand = true) {
    const ids = ["ESB", "PSI", "PBS", "BNF"]
    ids.forEach(id => {
        document.querySelectorAll(`calcite-list-item#${id}`).forEach(elem => {
            expand ? elem.setAttribute("expanded", "") : elem.removeAttribute("expanded")   
        });
    });
};

/**
 * Opens Layer List widget and closes others on right side, if applicable.
 * Used when data is added to the map.
 * @param {object} activeWidget - this value comes from the store
 * @param {string} dataPanelToOpen - this data panel id string will select the panel to open
 */
export function openRightPanel(activeWidget, dataPanelToOpen) {
    let shell = document.querySelector(`[component-id="shell-panel-end"]`);
    let layerPanel = document.querySelector(`[data-panel-id="${dataPanelToOpen}"]`)
    let targetFab = document.querySelector(`[id=${dataPanelToOpen}-fab]`);
    let rightExpand = document.querySelector(`[id=expand-right]`);
    // Given the right side panel is closed, when Add to map is clicked, 
    // the right side panel opens with the layer list visible
    if (!activeWidget.right) {
        layerPanel.removeAttribute("hidden");
        layerPanel.removeAttribute("closed");
        shell.removeAttribute("collapsed");
        targetFab.hidden = !targetFab.hidden;
        rightExpand.hidden = !rightExpand.hidden;
        activeWidget.right = dataPanelToOpen;
        document.querySelector(`[data-action-id=${activeWidget.right}]`).active = true;
    } else if (activeWidget.right !== dataPanelToOpen) {
        // Given the right side panel is open, when Add to map is clicked, 
        // the right side panel remains open and has layer list visible
        layerPanel.removeAttribute("hidden");
        layerPanel.removeAttribute("closed");
        document.querySelector(`[data-action-id=${activeWidget.right}]`).active = false;
        document.querySelector(`[data-panel-id=${activeWidget.right}]`).hidden = true;
        document.querySelector(`[data-panel-id=${activeWidget.right}]`).closed = true;
        document.querySelector(`[id=${activeWidget.right}-fab]`).hidden = true;
        activeWidget.right = dataPanelToOpen;
        document.querySelector(`[data-action-id=${activeWidget.right}]`).active = true;
        targetFab.hidden = !targetFab.hidden
        shell.removeAttribute("collapsed");
    }
};

export function isStringNotEmpty(str) {
  return typeof str === 'string' && str.trim().length > 0;
}

/**
 * Open the information modal.
 * @param {string} key - which modal to open.
 */
export function openInfo(key) {
    document.querySelector(`[id=${key}-info]`)?.setAttribute("open", "")
}