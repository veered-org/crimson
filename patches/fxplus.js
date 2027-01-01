import ModUtils from "../modUtils.js";
import fs from "fs";

// FX Plus: expose the live game internals the analysis features need.
// Every hook is optional: if the game changes and a pattern no longer matches,
// the build still succeeds and only the affected feature turns itself off.
export default (/** @type {ModUtils} */ modUtils) => {
    modUtils.waitForMinification(() => {
        if (process.env.FX_DUMP) fs.writeFileSync(process.env.FX_DUMP, modUtils.script);   // for writing hook patterns
        const hooks = [];
        const tryHook = (name, fn) => {
            try { fn(); hooks.push(name); }
            catch (e) { console.warn("[fxplus] hook '" + name + "' unavailable: " + String(e.message).split("\n")[0]); }
        };

        // Map view transform + map size: screen = mapX * scale - offX
        tryHook("view", () => modUtils.replaceOne(
            /(this\.(\w+)=function\((\w+)\)\{return Math\.floor\(\(\3\+(\w+)\)\/(\w+)\)\},this\.(\w+)=function\((\w+)\)\{return Math\.floor\(\(\7\+(\w+)\)\/\5\)\},this\.\w+=function\((\w+),(\w+)\)\{return 1<=\9&&1<=\10&&\9<(\w+)\.(\w+)-1&&\10<\11\.(\w+)-1\})/g,
            "window.__fxView=function(){return{ox:$4,oy:$8,s:$5,w:$11.$12,h:$11.$13}},$1"));

        // Raw map pixel data (RGBA bytes encoding owner / terrain)
        tryHook("pixels", () => modUtils.replaceOne(
            /,(this\.(\w+)=function\((\w+)\)\{return 208<=(\w+)\[\3\+3\]\},)/g,
            ",window.__fxPx=function(){return $4},$1"));

        // Income module: interest rate, soft cap (interest starts falling), hard cap
        tryHook("income", () => {
            const rate = modUtils.matchOne(/\((\w+)=(\w+)\.(\w+)\((\w+)\.(\w+)\)\)!==(\w+)\[5\]/g);
            const soft = modUtils.matchOne(/this\.(\w+)=function\((\w+)\)\{var (\w+)=Math\.min\((\w+)\.(\w+)\.(\w+)\(\2\),1024\),\2=this\.(\w+)\(\2\)\*\(1024-\3\);return Math\.max\(/g);
            const hard = modUtils.matchOne(/this\.(\w+)=function\((\w+)\)\{var (\w+)=Math\.min\(\w+\.\w+\.\w+\(\2\),1024\);return \w+\.\w+\(this\.\w+\(\2\)\*\(1024-\3\),1024\)\}/g);
            const tick = modUtils.matchOne(/this\.\w+=function\(\)\{this\.(\w+)\.(\w+)\+\+\},this\.(\w+)=function\(\)\{return this\.\1\.\2\}/g);
            const tickHolder = modUtils.matchOne(/\[7\]\+=(\w+)\.\w+,/g);
            const gainM = modUtils.matchOne(/(\w+)\.(\w+)\+=(\w+),(\w+)\.(\w+)\[(\w+)\]\+=\3\}/g);
            modUtils.replace(/^/, `window.__fxInc=function(){return{rate:function(p){return ${rate[2]}.${rate[3]}(p)},soft:function(p){return ${rate[2]}.${soft[1]}(p)},hard:function(p){return ${rate[2]}.${hard[1]}(p)},gain:function(){return ${gainM[1]}.${gainM[2]}},tick:function(){return ${tickHolder[1]}.${tick[3]}()}}};`);
        });

        // Base interest rate for a player's land share (the game's own table, before the early-game boost
        // and the above-peak cut): window.__fxBase(p). Defined the first time the game pays interest.
        tryHook("baseRate", () => modUtils.replaceOne(
            /(\w+)=(\w+)\[(\w+)\.(\w+)\(\((\w+)\.(\w+)-1\)\*(\w+)\.(\w+)\[(\w+)\],\5\.(\w+)\)\]/g,
            "(window.__fxBase||(window.__fxBase=function(q){return $2[$3.$4(($5.$6-1)*$7.$8[q],$5.$10)]})),$1=$2[$3.$4(($5.$6-1)*$7.$8[$9],$5.$10)]"));

        // Attack events: (attacker, troops, target) for alerts, feed and scouting
        tryHook("attacks", () => modUtils.replaceOne(
            /(this\.(\w+)=function\((\w+),(\w+),(\w+)\)\{)((\w+)\.(\w+)\.(\w+)\[\3\]=\7\.\8\.\9\[\5\]=8,)/g,
            "$1window.__fx&&__fx.plus&&__fx.plus.onAttack($3,$4,$5),$6"));

        // Border pixel list per player (used for border pressure + empty-land search)
        tryHook("borders", () => {
            const found = [...modUtils.script.matchAll(/(\w+)\.(\w+)\[(\w+)\]\.push\(\1\.(\w+)\[\3\]\[(\w+)\]\);break/g)];
            const names = new Set(found.map(m => m[1] + "." + m[4]));
            if (names.size !== 1) throw new Error("border list pattern matched " + names.size + " candidates");
            modUtils.replace(/^/, `window.__fxBorders=function(p){return ${[...names][0]}[p]};`);
        });

        // Graphics: route the terrain + territory draw through FX Plus (smooth edges, relief shading)
        tryHook("gfx", () => modUtils.replaceOne(
            /(\w+)\.imageSmoothingEnabled=(\w+)<3,\1\.drawImage\((\w+)\.(\w+),(\w+)\.(\w+)\(\),\5\.(\w+)\(\)\),(\w+)\.(\w+)\.(\w+)\(\),\1\.drawImage\((\w+),\5\.\6\(\),\5\.\7\(\)\)/g,
            "window.__fxGfx?__fxGfx.drawTerrain($1,$3.$4,$5.$6(),$5.$7(),$2):($1.imageSmoothingEnabled=$2<3,$1.drawImage($3.$4,$5.$6(),$5.$7())),$8.$9.$10(),"
            + "window.__fxGfx?__fxGfx.drawTerritory($1,$11,$3.$4,$5.$6(),$5.$7(),$2):$1.drawImage($11,$5.$6(),$5.$7())"));

        // Main menu: hide the Google Play / App Store / Discord / Instagram link buttons
        tryHook("noStoreLinks", () => modUtils.replaceOne(
            /(this\.\w+=function\(\)\{return)(!\(7===\w+\.\w+\(\)&&\w+\.\w+\.\w+\(\)\))\}/g,
            "$1 false&&$2}"));

        // Main menu: drop the faint giant logo watermark painted on the background map
        tryHook("noWatermark", () => modUtils.replaceOne(/(this\.\w+=function\(\)\{)(var \w+=Math\.floor\(\.3\*\w+\.\w+\),\w+=\w+\.\w+\("territorial\.io"\))/g, "$1return;$2"));

        // Menu background map: draw the high-quality upscaled version
        tryHook("hqBackground", () => modUtils.replaceOne(
            /(\w+)\.drawImage\((\w+)\.(\w+),0,0\),\1\.setTransform\(1,0,0,1,0,0\),\1\.fillStyle=/g,
            "window.__fxGfx?__fxGfx.drawBg($1,$2.$3):$1.drawImage($2.$3,0,0),$1.setTransform(1,0,0,1,0,0),$1.fillStyle="));

        // Expand hotkey: the game's own "attack empty land" order (only when you border empty land)
        tryHook("expand", () => {
            const m = modUtils.matchOne(/if\((\w+)\.(\w+)\((\w+)\)\)(\w+)\.(\w+)\.(\w+)\((\w+)\.(\w+)\(\),(\w+)\.(\w+)\);else for\(var/g);
            modUtils.replace(/^/, `window.__fxExpand=function(p){if(${m[1]}.${m[2]}(p)){${m[4]}.${m[5]}.${m[6]}(${m[7]}.${m[8]}(),${m[9]}.${m[10]});return!0}return!1};window.__fxCanExpand=function(p){return!!${m[1]}.${m[2]}(p)};window.__fxAttack=function(t){${m[4]}.${m[5]}.${m[6]}(${m[7]}.${m[8]}(),t);return!0};`);
        });

        // Boats: the game's own "click here to send a boat" order (same checks), and each player's coast pixels
        tryHook("boat", () => {
            const c = modUtils.matchOne(/\((\w+)\)\{(\w+)\.(\w+)\.(\w+)\((\w+)\.(\w+),\1\)&&(\w+)\.(\w+)\.(\w+)\((\w+)\.(\w+)\(\),(\w+)\.(\w+)\[7\]\)\}/g);
            const w = modUtils.matchOne(/this\.(\w+)=function\((\w+)\)\{return!!\w+\.\w+\.passableWater&&(\w+)\.(\w+)\.\w+!==\3\.\4\.\w+&&\3\.\4\.\w+\[\2\]!==\3\.\4\.\w+&&0!==(\w+)\.(\w+)\[\2\]\.length\}/g);
            modUtils.replace(w[0], w[0].replace(`this.${w[1]}=`, `this.${w[1]}=window.__fxCanBoat=`));
            modUtils.replace(/^/, `window.__fxBoat=function(px){return!!${c[2]}.${c[3]}.${c[4]}(${c[5]}.${c[6]},px)&&(${c[7]}.${c[8]}.${c[9]}(${c[10]}.${c[11]}(),${c[12]}.${c[13]}[7]),!0)};window.__fxCoast=function(p){return ${w[5]}.${w[6]}[p]};`);
        });
        // Boat launches (player, troops, target owner) and landings (player, troops, target, water pixel), for the coach
        tryHook("boatLaunch", () => modUtils.replaceOne(
            /(this\.(\w+)\[(\w+)\]=\w+\.\w+\.\w+\((\w+)\[\4\.length-1\],(\w+)\),this\.\w+=\(\w+\+1\)%65536,[^;]*?\w+\.\w+\.\w+\((\w+),\4\[\4\.length-1\],\5,\w+,(\w+)\),)/g,
            "$1window.__fx&&__fx.plus&&__fx.plus.onBoat($6,$7,this.$2[$3]),"));
        tryHook("boatLand", () => modUtils.replaceOne(
            /(\w+\.\w+\[(\w+)\]\.push\((\w+)<<2\),)(\w+\.\w+\(\2,(\w+),(\w+)\),\w+\.\w+\(\2,!0\)\):)/g,
            "$1window.__fx&&__fx.plus&&__fx.plus.onBoatLand($2,$5,$6,$3),$4"));

        // Leaderboard: smaller (Crimson setting) and expose its size for the emoji bar below it
        tryHook("leaderboard", () => {
            modUtils.replaceOne(/(\w+)=Math\.floor\(\.97\*\1\),\((\w+)=document\.createElement\("canvas"\)\)\.width=\1,\2\.height=(\w+),/g,
                "$1=Math.floor(.97*$1*(window.__fxLbScale||1)),$3=Math.floor($3*(window.__fxLbScale||1)),window.__fxLbW=$1,($2=document.createElement(\"canvas\")).width=$1,$2.height=$3,");
        });
        // Crimson draws its own leaderboard (bars, bot tags); skip the game's
        tryHook("hideLeaderboard", () => {
            const cv = modUtils.matchOne(/\((\w+)=document\.createElement\("canvas"\)\)\.width=(\w+),\1\.height=(\w+),(\w+)=\1\.getContext\("2d",\{alpha:!0\}\),(\w+)=\.025\*\2/g)[1];
            modUtils.replaceOne(new RegExp("(this\\.\\w+=function\\(\\)\\{)(\\w+\\.drawImage\\(" + cv + ",(\\w+)\\.(\\w+),\\3\\.\\4\\)\\})", "g"),
                "$1if(window.__fxHideLb)return;$2");
        });

        // Bright team colours (map): Crimson palette per team colour, no fade to grey, bright borders, your team edged.
        // Only colours change: the player-id bits in each pixel and the game's random-number calls stay exactly the same.
        tryHook("teamColors", () => {
            const hdr = modUtils.matchOne(/for\(var (\w+)=(\w+)\.\1,(\w+)=(\w+)\.\3,(\w+)=\4\.\5,(\w+)=\4\.\6,(\w+)=(\w+)\.\w+-1;0<=\7;\7--\)\{var (\w+)=\1\[\7\],(\w+)=/g);
            const ad = hdr[4], aE = hdr[8], ev = hdr[9], m4 = hdr[10], aC = hdr[7];
            modUtils.replaceOne(new RegExp("(" + hdr[6] + "\\[" + aC + "\\]=\\w+\\[" + ev + "\\]\\[2\\]\\+" + m4 + "\\*\\w+\\[" + ev + "\\]\\[2\\])\\}", "g"),
                `$1;window.__fxTeamRGB&&window.__fxTeamRGB(${ev},${m4},${aC},[${ad}.${hdr[3]},${ad}.${hdr[5]},${ad}.${hdr[6]}])}`);
            // every player's fill colour, for Crimson's lists and circle charts
            modUtils.replace(/^/, `window.__fxFill=function(p){return [${ad}.${hdr[3]}[p],${ad}.${hdr[5]}[p],${ad}.${hdr[6]}[p]]};`);
            // the border colour arrays, in r, g, b order (the game's names change with every update: never hardcode them)
            const edge = modUtils.matchOne(/(\w+)\[\w+\]=Math\.max\(\w+-40,3&\w+\),(\w+)\[\w+\]=Math\.max\(\w+-40,3&\w+\),(\w+)\[\w+\]=Math\.max\(\w+-40,3&\w+\)/g);
            // the fade toward grey: off for team games
            modUtils.replaceOne(/(\w+)\[(\w+)\]\+=(\w+)\((\w+)-\1\[\2\],2\),(\w+)\[\2\]\+=\3\(\4-\5\[\2\],2\),(\w+)\[\2\]\+=\3\(\4-\6\[\2\],2\)/g,
                `$1[$2]+=$3($4-$1[$2],${aE}.il&&window.__fxTeamOn?1e9:2),$5[$2]+=$3($4-$5[$2],${aE}.il&&window.__fxTeamOn?1e9:2),$6[$2]+=$3($4-$6[$2],${aE}.il&&window.__fxTeamOn?1e9:2)`);
            // after the game derives border / highlight colours: bright borders
            modUtils.replaceOne(/(\w+\[\w+\]=Math\.min\(\w+\+88,252\+\(3&\w+\)\)\)\}\}\(\))(\},this\.\w+=function\(\w+\)\{var \w+=\w+\.\w+;return)/g,
                `$1,${aE}.il&&window.__fxTeamEdge&&window.__fxTeamEdge([${ad}.${hdr[3]},${ad}.${hdr[5]},${ad}.${hdr[6]}],[${ad}.${edge[1]},${ad}.${edge[2]},${ad}.${edge[3]}])$2`);
        });

        // Team pie chart: Crimson draws it (card, donut) at the bottom left, just above the exit button
        tryHook("pie", () => {
            const exit = modUtils.matchOne(/\):\w+\.drawImage\(\w+,\w+\.gap,(\w+)\.(\w+)\)\},this\.\w+=function\(\w+\)\{return 0!==/g);
            const ado = modUtils.matchOne(/(\w+)\[(\w+)\.(\w+)\[(\w+)\.(\w+)\[(\w+)\]\]\]\+=(\w+)\.(\w+)\[\4\.\5\[\6\]\]/g);
            const adm = modUtils.matchOne(/\w+\(\w+,(\w+)\.(\w+)\[\1\.(\w+)\[\w+\]\],\w+,\w+,\w+,\w+\)/g);
            const cnt = modUtils.matchOne(/(\w+)=(\w+)\.(\w+);0<=\1;\1--\)(\w+)\+=(\w+)\[\1\],0===\5\[\1\]&&/g);
            const [, land, bj, fj] = ado, [, , adx, lW] = adm, [, , aE, a1G] = cnt;
            modUtils.replaceOne(/this\.(\w+)=function\(\)\{(\w+)\.(\w+)&&\(\2\.(\w+)\?(\w+)\.drawImage\((\w+),(\w+)\.gap,\7\.gap\):\5\.drawImage\(\6,\7\.gap,(\w+)\+2\*\7\.gap\)\)\}/g,
                `this.$1=function(){$2.$3||$2.$4||window.__fxPieFfa&&window.__fxPieFfa($5,{x:$7.gap,bottom:${exit[1]}.${exit[2]}-$7.gap,top:$8+2*$7.gap});$2.$3&&(window.__fxPie&&!$2.$4&&window.__fxPie($5,{land:${land},n:${aE}.${a1G},color:function(t){return ${bj}.${adx}[${bj}.${lW}[t]]},cidx:function(t){return ${bj}.${lW}[t]},team:function(p){return ${bj}.${fj}[p]},x:$7.gap,bottom:${exit[1]}.${exit[2]}-$7.gap,size:$6.height,top:$8+2*$7.gap})||($2.$4?$5.drawImage($6,$7.gap,$7.gap):$5.drawImage($6,$7.gap,$8+2*$7.gap)))}`);
        });

        // Attack boxes: Crimson can place the column (window.__fxAtkPos(i, step, count) -> canvas y); the game's clicks use the same spot
        tryHook("attackBoxesY", () => {
            const list = modUtils.matchOne(/function \w+\(\w+\)\{return \w+\.\w+\(\)\?\w+\.\w+-(\w+)\[\w+\]\.canvas\.width-/g)[1];
            modUtils.replaceOne(
                /function (\w+)\((\w+)\)\{return Math\.floor\(2\*(\w+)\.gap\+\((\w+)\.(\w+)\(\)\?[^)]*?:0\)\+\4\.\w+\+\2\*\(1\.3\*(\w+)\)\)\}/g,
                (m, f, a, bf, aV, aCg, a0y) => m.replace("{return ", `{return window.__fxAtkPos&&!${aV}.${aCg}()&&window.__fxAtkPos(${a},1.3*${a0y},${list}.length)!=null?Math.floor(window.__fxAtkPos(${a},1.3*${a0y},${list}.length)):`));
        });

        // Every player's land attacks (count / target / troops), for Crimson's "attacking you" list
        tryHook("attackData", () => {
            const gs = modUtils.matchOne(/(\w+)=(\w+)\.(\w+)\(\w+\.\w+\),function\(\w+,\1\)\{if\(\w+!==\1\)return 1;/g);
            const gx = modUtils.matchOne(/if\(\w+\[\w+\]\.\w+!==(\w+)\.(\w+)\(\w+\.\w+,\w+\)\)return 1;return\}/g);
            const gy = modUtils.matchOne(/(\w+)=(\w+)\.(\w+)\(\w+\.\w+,\w+\),\w+\(\1=\{/g);
            const ae = gs[2];
            modUtils.replace(/^/, `window.__fxAtkData={count:function(p){return ${ae}.${gs[3]}(p)},target:function(p,i){return ${gx[1]}.${gx[2]}(p,i)},troops:function(p,i){return ${gy[2]}.${gy[3]}(p,i)}};`);
        });

        // Attack boxes (top middle): Crimson draws each one in the same spot and size, so the game's buttons still line up
        tryHook("attackBoxes", () => {
            const o = modUtils.matchOne(/\{(\w+):\w+,(\w+):\w+,(\w+):\w+,(\w+):0,(\w+):!1,id:0,(\w+):!0,(\w+):!1,canvas:null,(\w+):null\}/g);
            const [, kI, iY, aCG, aC2, aC7, , aCJ] = o;
            const by = modUtils.matchOne(/function \w+\((\w+)\)\{\1\.canvas=document\.createElement\("canvas"\),\w+\.\w+\.font=\w+;var (\w+)=(\w+)\(\1\);\1\.\w+<(\w+)\.(\w+)&&0===\1\.id&&\(\2\+=Math\.floor\(\w+\.\w+\.measureText\((\w+)\.(\w+)\[\1\.\w+\]\+"000"\)\.width\)\),\2\+=2\*(\w+),/g);
            const [, , , aC0, aE, fi, ah, a2Y, a0y] = by;
            modUtils.replaceOne(/(\w+)\.drawImage\((\w+)\[(\w+)\]\.canvas,(\w+)\(\3\),(\w+)\(\3\)\)\}\}/g, (m, zE, a9O, aC, aCP, aCQ) => {
                const it = `${a9O}[${aC}]`;
                return `window.__fxAtk&&window.__fxAtk(${zE},{t:${it}.${kI},troops:${it}.${iY},max:${it}.${aCG},pct:${it}.${aC2},boat:1===${it}.id,sel:${it}.${aC7},cancel:${it}.${aCJ},`
                    + `name:${it}.${kI}<${aE}.${fi}?${ah}.${a2Y}[${it}.${kI}]:"",w:${it}.canvas.width,h:${a0y},right:${aC0}(${it})},${aCP}(${aC}),${aCQ}(${aC}))||${m.slice(0, -2)}}}`;
            });
        });

        // Quick emojis: send one, and read the current 9
        tryHook("emojis", () => {
            const send = modUtils.matchOne(/(\w+)===(\w+)\.(\w+)\?(\w+)\.(\w+)\.(\w+)\((\w+)\):\4\.(\w+)\.(\w+)\(\7,\1\)/g);
            modUtils.replace(/^/, `window.__fxSendEmoji=function(c){${send[4]}.${send[5]}.${send[6]}(c)};window.__fxSendEmojiTo=function(c,p){${send[4]}.${send[8]}.${send[9]}(c,p)};`);
            const list = modUtils.matchOne(/for\((\w+)=0;\1<9;\1\+\+\)(\w+)\.push\((\w+)\[\1\]\.(\w+)\);else/g);
            modUtils.replaceOne(/this\.show=function\((\w+),(\w+),(\w+)\)\{var (\w+);if\(/g,
                `window.__fxQuickEmojis=function(){return ${list[3]}.map(function(x){return x.${list[4]}})},this.show=function($1,$2,$3){var $4;if(`);
        });

        // the game's own target signal (click players, then a target): sends 🎯 "attack X" to those players only
        tryHook("targetSignal", () => {
            const m = modUtils.matchOne(/(\w+)\.(\w+)\(1,(\w+),!0\)&&(\w+)\.(\w+)\.(\w+)\(\3,(\w+)\)/g);
            modUtils.replace(/^/, `window.__fxSendTarget=function(r,t){r=r.slice(0,16);return ${m[1]}.${m[2]}(1,r,!0)?(${m[4]}.${m[5]}.${m[6]}(r,t),!0):!1};`);
        });

        // Emoji picker (click your own land): smaller emojis (window.__fxEmojiScale) and more on the first page (window.__fxEmojiExtra)
        tryHook("emojiPicker", () => {
            modUtils.replaceOne(/(\w+)=Math\.floor\(\((\w+\.\w+\.\w+\(\))\?\.075:\.0468\)\*(\w+\.\w+)\),(\w+)=Math\.floor\(\1\/3\)/g,
                "$1=Math.floor(($2?.075:.0468)*$3*(window.__fxEmojiScale||1)),$4=Math.floor($1/3)");
            const skip = modUtils.matchOne(/for\(\w+=0;\w+<(\w+\.\w+\.\w+);\w+\+\+\)(\w+)\.push\(\w+\.\w+\.\w+-\1\+\w+\)/g);
            modUtils.replaceOne(/for\((\w+)=0;\1<9;\1\+\+\)(\w+)\.push\((\w+)\[\1\]\.(\w+)\);else\{/g, (m, aC, a2j, a2i, sL) =>
                `{var fxf=window.__fxEmojiFirst&&window.__fxEmojiFirst();if(fxf&&fxf.length)for(${aC}=0;${aC}<fxf.length;${aC}++)${a2j}.push(fxf[${aC}]);else for(${aC}=0;${aC}<9;${aC}++)${a2j}.push(${a2i}[${aC}].${sL});if(window.__fxEmojiExtra)for(var fxq=${skip[1]};fxq<${skip[2]}.length&&${a2j}.length<9+window.__fxEmojiExtra;fxq++)${a2j}.indexOf(${skip[2]}[fxq])<0&&${a2j}.push(${skip[2]}[fxq])}else{`);
            // every emoji you pick in the picker counts toward your learned quick list
            modUtils.replaceOne(/if\(1024===(\w+)\)return this\.show\(/g, "if(1024!==$1&&window.__fxEmojiUsed&&window.__fxEmojiUsed($1),1024===$1)return this.show(");
        });

        // Top troop box and stats panel: Crimson draws its own versions
        tryHook("hideBalance", () => modUtils.replaceOne(
            /(this\.\w+=function\(\)\{)(0===(\w+)\.(\w+)\[(\w+)\.(\w+)\]\|\|\5\.(\w+)\|\|2===\3\.(\w+)\[\5\.\6\]\|\|(\w+)\.drawImage\()/g,
            "$1if(window.__fxHideBalance)return;$2"));
        tryHook("hideStats", () => {
            const getTime = modUtils.dictionary.getTime;
            const anchor = new RegExp("this\\." + getTime + "=function\\(\\)\\{return \\w+\\[7\\]\\}").exec(modUtils.script);
            if (!anchor) throw new Error("sidebar anchor not found");
            const re = /this\.(\w+)=function\(\)\{(\w+)\.drawImage\((\w+),(\w+),(\w+)\)\}/g;
            re.lastIndex = anchor.index;
            const m = re.exec(modUtils.script);
            if (!m || m.index - anchor.index > 20000) throw new Error("sidebar draw not found");
            const rep = `this.${m[1]}=function(){if(window.__fxHideStats)return;${m[2]}.drawImage(${m[3]},${m[4]},${m[5]})}`;
            modUtils.script = modUtils.script.slice(0, m.index) + rep + modUtils.script.slice(m.index + m[0].length);
        });

        // In-game messages (bottom right): Crimson shows them in its own box under the panel
        tryHook("messageFields", () => {
            const m = modUtils.matchOne(/\{\w+:\w+,(\w+):\w+,id:\w+,player:\w+,canvas:\w+,(\w+):\w+,/g);
            modUtils.replace(/^/, `window.__fxMsgF={text:"${m[1]}",color:"${m[2]}"};`);
        });
        // positions of the game's own words in its text table (they shift whenever the game adds a line)
        tryHook("words", () => {
            const src = fs.readFileSync("./game/latest.js", "utf8"), at = src.indexOf('"{0} broke the non-aggression pact."');
            const list = [...src.slice(src.lastIndexOf("[", at), src.indexOf("];", at)).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]);
            const multi = list.indexOf("Multiplayer"), settings = list.indexOf("Settings");
            if (at < 0 || multi < 0 || settings < 0) throw new Error("words not found");
            modUtils.replace(/^/, `window.__fxWords={multi:${multi},settings:${settings}};`);
        });
        tryHook("messages", () => modUtils.replaceOne(
            /(this\.\w+=function\(\)\{)(for\(var (\w+),(\w+)=(\w+)\(\),(\w+)=(\w+)\.length-1;0<=\6;\6--\)\3=\4-\(\6\+1\)\*(\w+),50===\7\[\6\]\.id\?)/g,
            "$1window.__fxMsgList=$7;if(window.__fxHideMsgs)return;$2"));

        // Peace vote: 1 = you can call one, 2 = a vote is open and you can vote yes
        tryHook("peace", () => {
            const m = modUtils.matchOne(/this\.(\w+)=function\(\)\{if\(!\((\w+)\.(\w+)\|\|\2\.(\w+)\|\|(\w+)\.(\w+)\)&&(\w+)\.(\w+)\.(\w+)\(\2\.(\w+)\)&&\7\.\8\.(\w+)\(1\)\)return (\w+)\.(\w+)\?\12\.(\w+)\(\2\.\10\)\?void (\w+)\.(\w+)\.(\w+)\(1\):void 0:void\(\12\.(\w+)\(\2\.\10\)&&\15\.\16\.(\w+)\(\)\)\}/g);
            const [, , g, r1, r2, n, nw, h, h7, hy, me, hx, ax, ib, ic, bB, iD, ie, ig, ia] = m;
            const ok = `!(${g}.${r1}||${g}.${r2}||${n}.${nw})&&${h}.${h7}.${hy}(${g}.${me})&&${h}.${h7}.${hx}(1)`;
            modUtils.replace(/^/, `window.__fxPeace={state:function(){if(!(${ok}))return 0;return ${ax}.${ib}?(${ax}.${ic}(${g}.${me})?2:0):(${ax}.${ig}(${g}.${me})?1:0)},`
                + `act:function(){if(!(${ok}))return!1;if(${ax}.${ib}){if(${ax}.${ic}(${g}.${me})){${bB}.${iD}.${ie}(1);return!0}return!1}if(${ax}.${ig}(${g}.${me})){${bB}.${iD}.${ia}();return!0}return!1}};`);
        });

        // Non-aggression pact with you: window.__fxPact(player) → true while the pact holds
        tryHook("pact", () => modUtils.replaceOne(
            /this\.(\w+)=function\((\w+)\)\{return 255===(\w+)\[\2\+2\*(\w+)\.(\w+)\]\}/g,
            "this.$1=window.__fxPact=function($2){return 255===$3[$2+2*$4.$5]},window.__fxSlot=function(p,s){return $3[p+s*$4.$5]}"));

        // Would a peace vote end in a stalemate (true) or make the largest player / team the winner (false)?
        tryHook("stalemate", () => modUtils.replaceOne(
            /this\.(\w+)=function\(\)\{var (\w+);return!\((\w+)\.(\w+)<3\|\|/g,
            "this.$1=window.__fxStalemate=function(){var $2;return!($3.$4<3||"));

        // Peace vote progress: [yes, yes needed, no, no needed, vote open]
        tryHook("peaceVotes", () => {
            const yes = modUtils.matchOne(/(\w+)\[0\]=\1\[1\]=0,/g)[1];
            const m = modUtils.matchOne(/(\w+)\[1\]=Math\.max\(\w+-\1\[0\],1\)\}/g);
            modUtils.replaceOne(/(\w+)\[1\]=Math\.max\((\w+)-\1\[0\],1\)\}/g,
                `$1[1]=Math.max($2-$1[0],1)}var fxVoteSelf=this;window.__fxVote=function(){return[${yes}[0],${m[1]}[0],${yes}[1],${m[1]}[1],!!fxVoteSelf.ib]};`);
        });

        // Attack-% bar: Crimson draws its own
        tryHook("hideBar", () => modUtils.replaceOne(
            /(this\.\w+=function\(\)\{)(this\.\w+\(\)&&\((\w+)\.drawImage\((\w+),(\w+),this\.(\w+)\),__fx\.settings\.keybindButtons\))/g,
            "$1if(window.__fxHideBar)return;$2"));

        modUtils.replace(/^/, `window.__fxHooks=${JSON.stringify(hooks)};`);
        console.log("FX Plus hooks: " + hooks.join(", "));
    });
};
