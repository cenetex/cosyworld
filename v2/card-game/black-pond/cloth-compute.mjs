import { batches, count, step } from "./cloth.mjs";

// One workgroup, with a separate multiplier for each constraint. Read back
// only the active traveller's offsets and velocities. WebGL never waits for it.
const kernel = `
struct Edge { a: u32, b: u32, alpha:f32 }
@group(0) @binding(0) var<storage,read> edges:array<Edge>;
@group(0) @binding(1) var<storage,read_write> state:array<f32>;
@group(0) @binding(2) var<storage,read> pressure:array<f32>;
var<workgroup> x: array<f32,32>;
@compute @workgroup_size(32)
fn main(@builtin(local_invocation_index) i:u32){
  let dt=f32(${step});
  var rest=state[i];
  var speed=state[i+32u];
  for(var frame=0u;frame<arrayLength(&pressure)/32u;frame++){
    x[i]=rest+0.9*speed*dt+(pressure[frame*32u+i]-42.0*rest)*dt*dt;
    workgroupBarrier();
    var multipliers=array<f32,${batches.length}>();
    for(var m=0u;m<${batches.length}u;m++){multipliers[m]=0.0;}
    for(var it=0u;it<3u;it++){
      for(var k=0u;k<${batches.length}u;k++){
        let edge=edges[k*32u+i];
        if(edge.b!=0u) {
          let weight=select(0.0,1.0,edge.a>=8u);
          let d=(x[edge.b]-x[edge.a]-edge.alpha*multipliers[k])/(weight+1.0+edge.alpha);
          multipliers[k]+=d;
          x[edge.a]+=d*weight;
          x[edge.b]-=d;
        }
        workgroupBarrier();
      }
    }
    let bounded=clamp(x[i],0.0,0.068);
    speed=(bounded-rest)/dt;
    rest=bounded;
    workgroupBarrier();
  }
  state[i]=rest;
  state[i+32u]=speed;
}`;

// GPU use is opt-in. Loss, validation errors and unsupported devices leave the
// same CPU solver available without interrupting the scene.
export async function createClothCompute(onFailure) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw Error("No WebGPU adapter");
  const device = await adapter.requestDevice();
  let active = true;
  function dispose() {
    if (active) {
      active = false;
      device.destroy();
    }
  }
  function fail() {
    if (!active) return;
    dispose();
    onFailure();
  }
  device.lost.then(fail);
  device.addEventListener("uncapturederror", fail);
  try {
    const pipeline = await device.createComputePipelineAsync({
      layout: "auto",
      compute: {
        module: device.createShaderModule({ code: kernel }),
        entryPoint: "main",
      },
    });
    const { STORAGE, COPY_DST, COPY_SRC, MAP_READ } = globalThis.GPUBufferUsage;
    const alloc = (size, usage) => device.createBuffer({ size, usage });
    const bytes = count * 8;
    const edgeData = new ArrayBuffer(batches.length * count * 12);
    const index = new Uint32Array(edgeData);
    const vals = new Float32Array(edgeData);
    batches.forEach((batch, k) =>
      batch.forEach(([a, b, alpha], i) => {
        const offset = (k * count + i) * 3;
        index[offset] = a;
        index[offset + 1] = b;
        vals[offset + 2] = alpha;
      }),
    );
    const edges = alloc(edgeData.byteLength, STORAGE | COPY_DST);
    const state = alloc(bytes, STORAGE | COPY_SRC | COPY_DST);
    const forces = alloc(count * 4 * 4, STORAGE | COPY_DST);
    const read = alloc(bytes, MAP_READ | COPY_DST);
    device.queue.writeBuffer(edges, 0, edgeData);
    const groups = Array.from({ length: 4 }, (_, i) =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: edges } },
          { binding: 1, resource: { buffer: state } },
          {
            binding: 2,
            resource: { buffer: forces, size: (i + 1) * count * 4 },
          },
        ],
      }),
    );
    // Different selections can overlap. Keep one transfer in flight per device.
    let busy = false;
    async function solve(p, v, pressure, n) {
      if (!active || busy) return new Float32Array([...p, ...v]);
      busy = true;
      try {
        device.queue.writeBuffer(state, 0, p);
        device.queue.writeBuffer(state, count * 4, v);
        device.queue.writeBuffer(forces, 0, pressure);
        const command = device.createCommandEncoder(),
          pass = command.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, groups[n - 1]);
        pass.dispatchWorkgroups(1);
        pass.end();
        command.copyBufferToBuffer(state, 0, read, 0, bytes);
        device.queue.submit([command.finish()]);
        await read.mapAsync(globalThis.GPUMapMode.READ);
        const value = new Float32Array(read.getMappedRange().slice(0));
        read.unmap();
        return value;
      } finally {
        busy = false;
      }
    }
    return { solve, fail, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
