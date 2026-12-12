"use strict";

function shoeMeshRenderer() {
  const surface=document.createElement("canvas");
  const gl=surface.getContext("webgl",{alpha:true,antialias:true});
  if(!gl)return null;

  const program=gl.createProgram();
  for(const [type,source] of [
    [gl.VERTEX_SHADER,`
      attribute vec3 point;
      attribute vec3 normal;
      attribute float sole;
      uniform mat4 projection;
      uniform vec3 upperColor;
      uniform vec3 soleColor;
      uniform float side;
      varying vec3 color;
      void main() {
        float shade = .69 + .43 * max(-.25, dot(normal, vec3(-.34,-.62*side,.70)));
        color = mix(upperColor, soleColor, sole) * shade;
        gl_Position = projection * vec4(point,1.);
      }`],
    [gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 color;
      void main() { gl_FragColor = vec4(color,1.); }`]
  ]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))return null;
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  const vertices=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  for(const [name,count,offset] of [["point",3,0],["normal",3,12],["sole",1,24]]) {
    const attribute=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute,count,gl.FLOAT,false,28,offset);
  }
  const uniforms=Object.fromEntries(["projection","upperColor","soleColor","side"].map(name=>[name,gl.getUniformLocation(program,name)]));
  const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  let current;

  return {render(mesh,design,project,pixelWidth,pixelHeight,width,height,mirrorSide) {
    if(gl.isContextLost())return null;
    if(surface.width!==pixelWidth)surface.width=pixelWidth;
    if(surface.height!==pixelHeight)surface.height=pixelHeight;
    gl.viewport(0,0,pixelWidth,pixelHeight);
    if(current!==mesh) {
      const data=new Float32Array(mesh.length*21);
      let offset=0;
      for(const face of mesh) {
        for(const point of face.points) {
          data.set(point,offset);
          data.set(face.normal,offset+3);
          data[offset+6]=face.part==="sole"?1:0;
          offset+=7;
        }
      }
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      current=mesh;
    }
    const origin=project([0,0,0]);
    const axes=[[1,0,0],[0,1,0],[0,0,1]].map(axis=>project(axis).map((value,i)=>value-origin[i]));
    const basis=axes.flatMap(([x,y,z])=>[2*x/width,-2*y/height,z/3,0]);
    gl.uniformMatrix4fv(uniforms.projection,false,[...basis,2*origin[0]/width-1,1-2*origin[1]/height,origin[2]/3,1]);
    gl.uniform3fv(uniforms.upperColor,rgb(design.upper));
    gl.uniform3fv(uniforms.soleColor,rgb(design.sole));
    gl.uniform1f(uniforms.side,mirrorSide);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,mesh.length*3);
    return surface;
  }};
}
