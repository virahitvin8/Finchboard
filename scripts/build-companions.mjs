import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import kawaii from 'react-kawaii';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';
const dir=new URL('../public/companions/',import.meta.url);
await fs.mkdir(dir,{recursive:true});
const characters={cat:[kawaii.Cat,'#9a86ee'],planet:[kawaii.Planet,'#68c9bb'],ghost:[kawaii.Ghost,'#f79b80'],cyborg:[kawaii.Cyborg,'#83abf5'],astronaut:[kawaii.Astronaut,'#f5bf69']};
for(const [name,[Component,color]] of Object.entries(characters)) {
  for(const mood of ['happy','excited','blissful']) {
    const svg=renderToStaticMarkup(React.createElement(Component,{size:240,mood,color})).replace('<svg ','<svg xmlns:xlink="http://www.w3.org/1999/xlink" ');
    await fs.writeFile(new URL(name+'-'+mood+'.svg',dir),svg);
    const base=fileURLToPath(new URL(name+'-'+mood,dir));
    await sharp(Buffer.from(svg)).resize(480,480).png().toFile(base+'.png');
    await sharp(Buffer.from(svg)).resize(480,480).flatten({background:'#f3efff'}).jpeg({quality:90}).toFile(base+'.jpg');
  }
}
const scene=new URL('../public/market-garden.svg',import.meta.url);
const sceneBase=fileURLToPath(new URL('../public/market-garden',import.meta.url));
await sharp(fileURLToPath(scene)).resize(760,312).png().toFile(sceneBase+'.png');
await sharp(fileURLToPath(scene)).resize(760,312).flatten({background:'#eee9ff'}).jpeg({quality:90}).toFile(sceneBase+'.jpg');
