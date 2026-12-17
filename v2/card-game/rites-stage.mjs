import { shoreRig } from "./shore-rig.mjs";
import { actorHeight } from "./shore-route.mjs";
import { greekModels } from "./greek-models.mjs";
import { link } from "./render/tracing.mjs";
import { brush } from "./render/paint.mjs";
import { weakDevice } from "./depth-parallax.mjs";
import { sub, cross, unit, dot, geometry } from "./rites-mesh.mjs";
import { vertex, fragment, screen, sky, finish } from "./rites-light.mjs";
import { buildSet } from "./rites-sets.mjs";

export function lens(eye,target,angle,aspect) {
  const forward=unit(sub(target,eye)), side=unit(cross(forward,[0,1,0]));
  const up=cross(side,forward);
  const focal=1/Math.tan(angle*Math.PI/360);
  const sy=focal*Math.min(1,Math.max(.46,aspect/.94));
  const scale=[sy/aspect,sy];
  function project(point) {
    const v=sub(point,eye), z=dot(v,forward);
    return [.5+.5*dot(v,side)*scale[0]/z,.5+.5*dot(v,up)*sy/z,z];
  }
  return {eye,basis:[...side,...up,...forward],scale,project,focus: .105/Math.hypot(...sub(target,eye))};
}

function orientation(pitch,yaw,roll) {
  const a=Math.cos(pitch),b=Math.sin(pitch),c=Math.cos(yaw),d=Math.sin(yaw);
  const e=Math.cos(roll),f=Math.sin(roll);
  return [c*e,f,-d*e,d*b-c*f*a,e*a,c*b+d*f*a,d*a+c*f*b,-e*b,c*a-d*f*b];
}

const greek=greekModels();
async function model(id,signal) {
  if (id.startsWith("greek-")) return greek(id,signal);
  const res=await fetch(new URL("./assets/black-pond/"+id+".glb",import.meta.url),{signal});
  if(!res.ok) throw Error("Missing traveller");
  return res.arrayBuffer();
}

export async function createStage(canvas,setting,ids,signal) {
  const court=setting==="court";
  const bytes=await Promise.all(ids.map(id=>model(id,signal)));
  signal.throwIfAborted();
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:false,depth:false});
  if(!gl) throw Error("WebGL2 unavailable");
  const cleanup=[];
  function dispose() {
    for (const release of cleanup.splice(0)) release();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  function allocate(kind,...args) {
    const value=gl["create"+kind](...args);
    cleanup.push(()=>gl["delete"+kind](value));
    return value;
  }
  function shader(v,f) {
    const program=link(gl,v,f);
    cleanup.push(()=>gl.deleteProgram(program));
    const u={program};
    for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
      const name=gl.getActiveUniform(program,i).name.replace("[0]","");
      u[name]=gl.getUniformLocation(program,name);
    }
    return u;
  }
  function batch(vertices) {
    const buffer=allocate("Buffer"), vao=allocate("VertexArray");
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
    }
    const count=vertices?.length/9;
    if(vertices)gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    let capacity=0;
    return data=>{
      gl.bindVertexArray(vao);
      if(data){
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        if(data.byteLength>capacity){
          capacity=data.byteLength*2;
          gl.bufferData(gl.ARRAY_BUFFER,capacity,gl.DYNAMIC_DRAW);
        }
        gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
      }
      gl.drawArrays(gl.TRIANGLES,0,data?data.length/9:count);
      gl.bindVertexArray(null);
    };
  }
  try {
    const rig=new Map();
    for(const [i,id] of ids.entries()){
      const actor=await shoreRig(gl,bytes[i],null,id.startsWith("greek-")?actorHeight(id):undefined);
      cleanup.push(actor.dispose);
      signal.throwIfAborted();
      rig.set(id,actor);
    }
    const background=shader(screen,sky);
    gl.uniform1i(background.brushMap,3);
    const post=shader(screen,finish);
    const u=shader(vertex,fragment);
    const tile=brush(gl,u);
    cleanup.push(()=>gl.deleteTexture(tile));
    const paint=allocate("Texture"), fb=allocate("Framebuffer"), depth=allocate("Renderbuffer");
    gl.bindTexture(gl.TEXTURE_2D,paint);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    const light=weakDevice({deviceMemory:navigator.deviceMemory,
      hardwareConcurrency:navigator.hardwareConcurrency,saveData:navigator.connection?.saveData});
    let width=0,height=0;
    function size(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w || !h || gl.isContextLost()) throw Error("Stage unavailable");
      const scale=Math.min(light?1:1.45,(light?960:1800)/Math.max(w,h));
      const x=Math.round(w*scale),y=Math.round(h*scale);
      if(x===width && y===height)return;
      width=canvas.width=x;
      height=canvas.height=y;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,paint);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,x,y,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,x,y);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,paint,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error("Stage framebuffer");
      gl.viewport(0,0,x,y);
    }
    function landscape(){
      const land=geometry(setting==="vision"?1024:34000);
      if(setting==="vision") {
        // When the seer changes far from the court, keep the vision independent of place.
        land.rod([0,-.12,0],[0,0,0],5,5,0x17233f,64);
        for(let i=0;i<70;i++){
          const a=Math.PI*i/35;
          land.ball([2*Math.cos(a),.003,2*Math.sin(a)],[.014,.008,.014],0xf7b856,5,2);
        }
      } else buildSet(land,court);
      return batch(land.vertices());
    }
    const set=landscape(), props=batch(), mesh=geometry(5000);
    const shadows=new Float32Array(32), cast=[];
    let shot,shade,flare;
    const stage={
      mesh,
      get aspect(){return width/height;},
      camera(eye,target,fov){shot=lens(eye,target,fov,width/height);},
      shadow(x,z,rx,rz,alpha=.5){
        if(shade>=32) return;
        shadows.set([x,z,.93/rx,.93/rz],shade);
        shade+=4;
        if(alpha>.69) stage.shadow(x,z,rx*.72,rz*.74);
      },
      light(point,power){flare=[...point,power];},
      actor(id,{at,yaw=0,pitch=0,roll=0,clip="Idle",seconds=0,joints,reach,face,tide=0}) {
        const actor=rig.get(id);
        if(!actor) return at;
        const rot=orientation(pitch,yaw,roll);
        const v=sub(shot.eye,at);
        const eye=[0,3,6].map(i=>dot(v,rot.slice(i,i+3)));
        const dist=Math.hypot(eye[0],eye[2]) || .01;
        const cam={turn:Math.atan2(-eye[0],eye[2]),ray:[0,-eye[1]/dist,1/dist],portraitWeights:face};
        const grip=actor.pose(seconds,actor.clips.has(clip)||clip==="Repose"?clip:"Idle",null,1,joints,reach,cam);
        cast.push({actor,rot,at,tide,rest:clip==="Repose"});
        return at.map((v,i)=>v+rot[i]*grip[12]+rot[i+3]*grip[13]+rot[i+6]*grip[14]);
      },
    };
    function render(direct,dusk = court ? .79 : .12) {
      size();
      cast.length=shade=0;
      shadows.fill(10000);
      flare=[0,1,0,0];
      mesh.clear();
      direct(stage);
      function view(p){
        gl.useProgram(p.program);
        gl.uniform3fv(p.eye,shot.eye);
        gl.uniformMatrix3fv(p.basis,false,shot.basis);
        gl.uniform2fv(p.scale,shot.scale);
        gl.uniform1f(p.dusk,dusk);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      view(background);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);
      view(u);
      gl.uniform1f(u.court,Number(court));
      gl.uniform4fv(u.flare,flare);
      gl.uniform4fv(u.shadows,shadows);
      gl.uniform1i(u.part,-1);
      gl.uniform1f(u.tide,0);
      set();
      props(mesh.vertices());
      for(const {actor,rot,at,tide,rest} of cast){
        gl.uniform3fv(u.root,at);
        gl.uniform1f(u.tide,tide);
        gl.uniform1i(u.reposed,Number(rest));
        gl.uniformMatrix3fv(u.rotate,false,rot);
        gl.uniformMatrix4fv(u.bones,false,actor.skin);
        actor.draw(u.part, u.vertexOffset);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.useProgram(post.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,paint);
      gl.uniform2f(post.px,1/width,1/height);
      gl.uniform1f(post.focus,shot.focus);
      const [x,y,z]=shot.project(flare);
      gl.uniform4f(post.glow,x,y,z>0?flare[3]*.28:0,14*z*z/(shot.scale[1]*shot.scale[1]));
      gl.drawArrays(gl.TRIANGLES,0,3);
      return shot.project;
    }
    return {render,dispose};
  } catch(e) {
    dispose();
    throw e;
  }
}
