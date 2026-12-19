"use strict";
const fs=require("node:fs");
const path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"src",f),"utf8");
const output=read("index.html").replace("<!-- STYLE -->",()=>"<style>\n"+read("style.css")+"</style>")
  .replace("<!-- CORE -->",()=>"<script>\n"+read("core.js")+"</script>")
  .replace("<!-- SCRIPT -->",()=>"<script>\n"+read("app.js")+"</script>");
fs.mkdirSync(path.join(__dirname,"dist"),{recursive:true});
fs.writeFileSync(path.join(__dirname,"dist","KeyspanAtlas.html"),output);
