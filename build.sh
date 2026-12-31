#!/bin/sh
# Builds the Blood core and packs it into one self contained page: dist/index.html
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
blood build shooter.root --target wasm32-unknown-unknown --emit cdylib -o game.wasm
mkdir -p dist
node -e '
const fs=require("fs");
const page=fs.readFileSync("web/index.html","utf8"),b64=fs.readFileSync("game.wasm").toString("base64");
if(!page.includes("/*WASM*/"))throw Error("placeholder missing");
fs.writeFileSync("dist/index.html",page.replace("/*WASM*/",()=>"const WASM_B64=\""+b64+"\";"));
console.log("dist/index.html",fs.statSync("dist/index.html").size,"bytes");'
