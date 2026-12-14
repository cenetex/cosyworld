export const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
export const unit = v => {
  const length = Math.hypot(...v) || 1;
  return v.map(x => x/length);
};
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

const circles = new Map();
function circle(n) {
  if (!circles.has(n)) circles.set(n, Array.from({length:n}, (_,i) =>
    [Math.cos(2*Math.PI*i/n), Math.sin(2*Math.PI*i/n)]));
  return circles.get(n);
}

// Nine floats per vertex. Keep the actor props in one reusable stream and bake the set once.
export function geometry(triangles = 2048) {
  let data = new Float32Array(27*triangles), cursor = 0;
  function tri(a,b,c,color) {
    if (cursor + 27 > data.length) {
      const next = new Float32Array(2*data.length);
      next.set(data);
      data = next;
    }
    const n = unit(cross(sub(b,a),sub(c,a)));
    const rgb = typeof color === "number"
      ? [(color>>16&255)/255,(color>>8&255)/255,(color&255)/255] : color;
    for (const point of [a,b,c]) {
      data.set(point,cursor);
      data.set(n,cursor+3);
      data.set(rgb,cursor+6);
      cursor+=9;
    }
  }
  function quad(a,b,c,d,color) {
    tri(a,b,c,color);
    tri(c,d,a,color);
  }
  function join(a,b,color) {
    for (let i=0,j=a.length-1;i<a.length;j=i++) quad(a[j],a[i],b[i],b[j],color);
  }
  function box([x,y,z],[w,h,d],color,yaw=0) {
    const c=Math.cos(yaw)*.5,s=Math.sin(yaw)*.5;
    const ring=dy=>[[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v])=>
      [x+c*u+s*v,y+dy,z+c*v-s*u]);
    const a=ring(-h*.5), b=ring(h*.5);
    quad(...a,color);
    join(a,b,color);
    quad(...b,color);
  }
  function rod(a,b,r1,r2,color,sides=10) {
    const n=unit(sub(b,a)), u=unit(cross(n,Math.abs(n[1])>.95?[1,0,0]:[0,1,0])), v=cross(u,n);
    const ring=(p,r)=>circle(sides).map(([x,y])=>p.map((q,i)=>q+r*(x*u[i]+y*v[i])));
    const left=ring(a,r1),right=ring(b,r2);
    for(let i=0,j=sides-1;i<sides;j=i++){
      if(r1) tri(a,left[i],left[j],color);
      if(r2) tri(b,right[i],right[j],color);
      if(r1) tri(left[j],left[i],right[i],color);
      if(r2) tri(right[i],right[j],left[j],color);
    }
  }
  function ball([x,y,z],[w,h,d],color,sides=10,rings=6) {
    let prev;
    for (let i=1;i<rings;i++){
      const a=Math.PI*(i/rings-.5), c=Math.cos(a);
      const row=circle(sides).map(([u,v])=>[x+u*w*c,y+h*Math.sin(a),z+v*d*c]);
      if(prev) join(prev,row,color);
      for(let k=0,j=sides-1;k<sides;j=k++){
        if(i===1) tri([x,y-h,z],row[j],row[k],color);
        if(i===rings-1) tri([x,y+h,z],row[k],row[j],color);
      }
      prev=row;
    }
  }
  return {tri,quad,rod,ball,box, clear(){cursor=0;}, vertices:()=>data.subarray(0,cursor)};
}
