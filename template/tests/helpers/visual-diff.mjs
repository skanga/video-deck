// Self-contained so the same comparator runs in Node tests and in a browser canvas.
export function comparePixels(expected, actual, {channelThreshold=24,maxDifferentRatio=0.001}={}) {
  if(expected.width!==actual.width || expected.height!==actual.height)throw new Error('Image dimensions differ');
  const pixels=expected.width*expected.height;
  if(!pixels || expected.data.length!==pixels*4 || actual.data.length!==pixels*4)throw new Error('Invalid pixel buffer');
  const diff=new Uint8ClampedArray(pixels*4);
  let different=0;
  for(let i=0;i<diff.length;i+=4) {
    const changed=[0,1,2,3].some(channel=>Math.abs(expected.data[i+channel]-actual.data[i+channel])>channelThreshold);
    if(changed) {
      different++;diff.set([255,0,80,255],i);
    } else {
      const grey=Math.round((actual.data[i]+actual.data[i+1]+actual.data[i+2])/6);
      diff.set([grey,grey,grey,255],i);
    }
  }
  const ratio=different/pixels;
  return {pass:ratio<=maxDifferentRatio,different,ratio,diff};
}
