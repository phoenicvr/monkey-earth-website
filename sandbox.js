(function () {
"use strict";
var grid=document.getElementById("block-grid"), status=document.getElementById("sandbox-status"), nameInput=document.getElementById("build-name");
if(!grid)return;
var types={grass:"#58c878",stone:"#8998a5",dirt:"#a66c45",sand:"#e7c66d",water:"#369de0",neon:"#a879ff"};
var selected="grass",cells=Array(108).fill(null),storageKey="monkeyEarthSandboxBuildsV1";
function say(message){status.textContent=message;}
function render(){
grid.textContent="";
cells.forEach(function(type,index){
var button=document.createElement("button");button.type="button";button.className="grid-cell"+(type?" filled":"");button.setAttribute("role","gridcell");
button.setAttribute("aria-label","Row "+(Math.floor(index/12)+1)+", column "+(index%12+1)+(type?", "+type:" empty"));
if(type)button.style.setProperty("--block-color",types[type]||types.grass);
button.addEventListener("click",function(){cells[index]=selected==="erase"?null:selected;render();});
grid.appendChild(button);
});
var count=cells.filter(Boolean).length;document.getElementById("block-count").textContent=count+" block"+(count===1?"":"s")+" placed";
}
document.querySelectorAll(".block-tool").forEach(function(button){button.addEventListener("click",function(){
selected=button.dataset.type;document.querySelectorAll(".block-tool").forEach(function(item){item.setAttribute("aria-pressed",String(item===button));});
});});
var erase=document.createElement("button");erase.type="button";erase.className="block-tool";erase.dataset.type="erase";erase.innerHTML='<span class="swatch" style="background:repeating-linear-gradient(45deg,#8998a5 0 4px,#273944 4px 8px)"></span>Eraser';
erase.setAttribute("aria-pressed","false");document.getElementById("block-tools").appendChild(erase);
erase.addEventListener("click",function(){selected="erase";document.querySelectorAll(".block-tool").forEach(function(item){item.setAttribute("aria-pressed",String(item===erase));});});
function readBuilds(){try{var value=JSON.parse(localStorage.getItem(storageKey)||"[]");return Array.isArray(value)?value:[];}catch(e){return [];}}
function writeBuilds(list){localStorage.setItem(storageKey,JSON.stringify(list));}
function snapshot(){return {format:"monkey-earth-sandbox",version:1,name:(nameInput.value.trim()||"Untitled build").slice(0,40),width:12,height:9,blocks:cells.slice(),updatedAt:new Date().toISOString()};}
function loadBuild(build){if(!build||!Array.isArray(build.blocks)||build.blocks.length!==108)throw new Error("That build file is not valid.");cells=build.blocks.map(function(type){return Object.prototype.hasOwnProperty.call(types,type)?type:null;});nameInput.value=String(build.name||"Imported build").slice(0,40);render();}
function refreshSaved(){
var host=document.getElementById("saved-builds"),list=readBuilds();host.textContent="";
if(!list.length){var empty=document.createElement("p");empty.className="sandbox-note";empty.textContent="No saved builds yet.";host.appendChild(empty);return;}
list.forEach(function(build,index){var row=document.createElement("div");row.className="saved-item";var label=document.createElement("span");label.textContent=build.name||"Untitled build";var actions=document.createElement("span");var load=document.createElement("button");load.textContent="Load";load.addEventListener("click",function(){try{loadBuild(build);say("Loaded "+(build.name||"build")+".");}catch(e){say(e.message);}});
var remove=document.createElement("button");remove.textContent="Delete";remove.addEventListener("click",function(){var next=readBuilds();next.splice(index,1);writeBuilds(next);refreshSaved();say("Saved build deleted.");});
actions.append(load,remove);row.append(label,actions);host.appendChild(row);});
}
document.getElementById("save-build").addEventListener("click",function(){try{var build=snapshot(),list=readBuilds();var existing=list.findIndex(function(item){return item.name===build.name;});if(existing>=0)list[existing]=build;else list.unshift(build);writeBuilds(list.slice(0,30));refreshSaved();say("“"+build.name+"” saved in this browser.");}catch(e){say("Could not save. Browser storage may be unavailable or full.");}});
document.getElementById("clear-grid").addEventListener("click",function(){cells=Array(108).fill(null);render();say("Build area cleared. Save if you want to keep the empty layout.");});
document.getElementById("export-build").addEventListener("click",function(){var blob=new Blob([JSON.stringify(snapshot(),null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=(snapshot().name.toLowerCase().replace(/[^a-z0-9]+/g,"-")||"sandbox-build")+".json";a.click();URL.revokeObjectURL(url);say("Build exported as JSON.");});
document.getElementById("import-build").addEventListener("click",function(){document.getElementById("import-file").click();});
document.getElementById("import-file").addEventListener("change",function(event){var file=event.target.files&&event.target.files[0];if(!file)return;var reader=new FileReader();reader.onload=function(){try{var build=JSON.parse(String(reader.result));loadBuild(build);say("Build imported. Save it to add it to your saved builds.");}catch(e){say(e.message||"Could not read that JSON file.");}};reader.readAsText(file);event.target.value="";});
render();refreshSaved();
})();