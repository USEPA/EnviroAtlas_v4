<script>
    import { addLayer, getEaData, removeLayer, openRightPanel, getEALayerObject } from "src/shared/utilities.js";
    import SubtopicDetails from "src/components/DataCatalog/SubtopicDetails.svelte";
    import { activeWidget } from "src/store.ts";
    import { mount } from 'svelte';

    export let subtopic;
    export let view;
    export let layerID = null;
    let detailsObj = {};
    let detailsArray = [];
    // Subtopics with only one layer to list by subtopic name instead of layer name
    const useSubtopicName = new Set([58, 59]);

    async function getEALayerId() {
        if (subtopic.layers.length < 2) {
            layerID = subtopic.layers[0].layerID
        }
        console.log('EA Layer: ', layerID)
        let lObject = await getEALayerObject(layerID);
        // TODO: error handle if lObject is empty 
        addLayer(lObject, view);
        // If there is a layer added, open the Layer List
        if (lObject) {
            openRightPanel($activeWidget, "layers");
        }
    }

    function subtopicSelected(event) {
        layerID = event.target.value;
        console.log(layerID);
        if (this.checked) {
            console.log('checked!')
            getEALayerId()
        } if (!this.checked) {
            console.log('unchecked!')
            removeLayer(event.target.name, view)
        }
    }

    function isLyrVisible(layer) {
        return layer.isVisible
    }

    async function getSubtopicDetails () {
        // Use api to get detailsObj and pass to the SubtopicDetails component with subtopic 
        console.log(subtopic)
        if (subtopic.layers.length < 2) {
            layerID = subtopic.layers[0].layerID
            let detailsParams = {
                select: encodeURIComponent(`{"layerID":1,"description":1,"dfsLink":1,"HUBsearch":1,"agoID":1,"metadataID":1,"url":1}`)
            };
            let detailsObj = await getEaData(`/ea/api/layers/${layerID}`, detailsParams);
            let findPopover = document.querySelector(`[reference-element="${subtopic.subTopicID}-details-popover-button"]`);
            if (!findPopover) {
                mount(SubtopicDetails, {
                    target: document.body,
                    props: { subtopic, detailsObj },
                });
                console.log(detailsObj)
            }
            let popover = document.querySelector(`[reference-element="${subtopic.subTopicID}-details-popover-button"]`);
            popover.setAttribute("open", "true");
            return detailsObj
        } else {
            for (const lyr of subtopic.layers) {
                layerID = lyr.layerID
                let detailsParams = {
                    select: encodeURIComponent(`{"layerID":1,"description":1,"dfsLink":1,"DownloadSource":1,"metadataID":1,"subLayerName":1,"agoID":1,"url":1}`)
                };
                let details = await getEaData(`/ea/api/layers/${layerID}`, detailsParams);
                detailsArray.push(details)
            }
            let findPopover = document.querySelector(`[reference-element="${subtopic.subTopicID}-details-popover-button"]`);
            if (!findPopover) {
                mount(SubtopicDetails,{
                    target: document.body,
                    props: { subtopic, detailsArray },
                });
            }
            let popover = document.querySelector(`[reference-element="${subtopic.subTopicID}-details-popover-button"]`);
            popover.setAttribute("open", "true");
            return detailsArray
        }
    }

    let dataTypeDict = {
        'Summarized by Census Block Group': 'cbg', 
        'Summarized by Census Tracts': 'ctr',
        'Points, Lines, or Polygons': 'plp',
        'Non-summarized grid data':'grid',
        'Summarized by HUC12':'huc12',
        '': ''
    }
</script>

{#if subtopic.isVisible && subtopic.visLayerCount > 0}
{#each Object.entries(dataTypeDict) as [dTypeLabel, dTypeValue] (dTypeLabel)}
    {#if subtopic.sourceType == dTypeValue}
<calcite-list-item 
    id={subtopic.layers.length > 1 ? 'not-header-subtopic' : 'not-header'}
    style={subtopic.visLayerCount > 1 ? "margin-left: 10px" : ""}
    label={subtopic.visLayerCount > 1 || (subtopic.layers.length === 1 && useSubtopicName.has(subtopic.subTopicID)) ? subtopic.name : subtopic.layers.find(isLyrVisible)?.name}
    description={dTypeLabel} 
    on:calciteListItemSelect={e=>e.stopPropagation()}
    >
        {#if subtopic.visLayerCount == 1}
        <calcite-checkbox 
            slot="actions-start" 
            aria-checked="false" 
            role="checkbox" 
            style="padding: 0 10px;"
            tabindex="0"
            value={subtopic.layers.find(isLyrVisible)?.layerID}
            name={subtopic.layers.find(isLyrVisible)?.name}
            on:calciteCheckboxChange={subtopicSelected}
        ></calcite-checkbox>
        {/if}
        <calcite-action 
            tabindex="-1"
            role="button"
            text="Details" 
            icon="information" 
            scale="m" 
            slot="actions-end" 
            id="{subtopic.subTopicID}-details-popover-button"
            on:click={() => getSubtopicDetails()}
            on:keydown={() => getSubtopicDetails()}>
        </calcite-action>
        {#if subtopic.visLayerCount > 1}
        <div slot="content-bottom" id="concernFilterDiv">
            {#each subtopic.layers as layer (layer.layerID)}
            {#if layer.isVisible}
                <calcite-label scale='s' layout="inline">
                    <calcite-checkbox 
                        name={layer.name} 
                        value={layer.layerID} 
                        on:calciteCheckboxChange={subtopicSelected}
                   ></calcite-checkbox>
                    {layer.subLayerName}
                </calcite-label>
            {/if}
            {/each}
        </div>
        {/if}
</calcite-list-item>
    {/if}
{/each}
{/if}

<style>
    #not-header {
        --calcite-list-background-color: #fff;
        --calcite-list-background-color-hover: none;
        --calcite-list-background-color-press: none;
        --calcite-spacing-xxs: 0;
        --calcite-font-weight-normal: 400;
        font-size: var(--calcite-font-size--2)  
    } 

    #not-header-subtopic {
        --calcite-list-background-color: #fff;
        --calcite-list-background-color-hover: none;
        --calcite-list-background-color-press: none;
        --calcite-spacing-xxs: 0;
        --calcite-font-weight-normal: 400;
        font-size: var(--calcite-font-size--2)  
    } 

    #concernFilterDiv {
        padding-left: 16px;
        box-sizing: border-box;
        display: flex;
        flex-wrap: wrap;
        gap: 4px 5px;
        width: 100%;
        max-width: 400px;
    }

    calcite-label {
        box-sizing: border-box;
        padding-right: 5px;
        text-wrap: balance;
        overflow-wrap: anywhere;
    }
</style>