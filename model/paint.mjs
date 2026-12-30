export {gpu,cpu};
function gpu(gl,texture,meshes){
  const prog=gl.createProgram();
  function compile(type,src){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);
  }
  compile(gl.VERTEX_SHADER,'attribute vec2 pos,uv; uniform vec4 camera; varying vec2 st;void main(){st=uv;vec2 pt=vec2(pos.x*1024.+512.,768.-pos.y*1024.);gl_Position=vec4(pt*camera.xy+camera.zw,0.,1.);}');
  compile(gl.FRAGMENT_SHADER,'precision highp float; varying vec2 st;uniform sampler2D atlas;uniform float alpha;void main(){gl_FragColor=texture2D(atlas,st)*alpha;}');
  gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const pos=gl.getAttribLocation(prog,'pos'),uv=gl.getAttribLocation(prog,'uv'),alpha=gl.getUniformLocation(prog,'alpha');
  gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(uv);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  const t=gl.TEXTURE_2D;
  gl.bindTexture(t,gl.createTexture());
  gl.texImage2D(t,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
  gl.generateMipmap(t);
  gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  function buffer(target,values){
    const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,values,gl.STATIC_DRAW);return b;
  }
  const stash=meshes.ids.map((_,i)=>({
    uv:buffer(gl.ARRAY_BUFFER,meshes.uvs[i]),tri:buffer(gl.ELEMENT_ARRAY_BUFFER,meshes.triangles[i])
  }));
  const positions=gl.createBuffer(),camera=gl.getUniformLocation(prog,'camera');let last='rest';
  gl.clearColor(0,0,0,0);
  return (list,s,v,skin)=>{
    const {scale,x,y,w,h}=v;
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.uniform4f(camera,2*scale/w,-2*scale/h,2*x/w-1,1-2*y/h);
    if(last!==skin){
      if(skin==='rest') gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,texture);
      else gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,skin);
      gl.generateMipmap(t);
      last=skin;
    }
    gl.clear(gl.COLOR_BUFFER_BIT);
    for(const i of list){
      if(!s.drawableVisible[i]||s.drawableOpacity[i]<.001)continue;
      gl.bindBuffer(gl.ARRAY_BUFFER,positions);gl.bufferData(gl.ARRAY_BUFFER,s.drawableVertices[i],gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,stash[i].uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
      gl.uniform1f(alpha,s.drawableOpacity[i]);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,stash[i].tri);
      gl.drawElements(gl.TRIANGLES,meshes.triangles[i].length,gl.UNSIGNED_SHORT,0);
    }
  };
}
// No WebGL, e.g. on some in-app browsers. Sample the same deformed triangles
// in software. No overlapping clip edges on the fine lip and eyelid texture.
function cpu(canvas,texture,meshes){
  const scratch=document.createElement('canvas');scratch.width=texture.width;scratch.height=texture.height;
  const temp=scratch.getContext('2d');temp.drawImage(texture,0,0);
  const side=scratch.width;let pixels=temp.getImageData(0,0,side,side).data,last="rest";
  let w=0,h=0;
  const ctx=canvas.getContext('2d');let out,buf;
  const uv=meshes.uvs.map(u=>u.map(v=>v*side-.5));
  const coords=uv.map(u=>new Float32Array(u.length));
  return (list,s,v,skin)=>{
    if(last!==skin){
      temp.clearRect(0,0,1024,1536);
      temp.drawImage(skin==='rest'?texture:skin,0,0);
      pixels=temp.getImageData(0,0,side,side).data;last=skin;
    }
    if(w!==canvas.width||h!==canvas.height){
      w=canvas.width;h=canvas.height;out=ctx.createImageData(w,h);buf=out.data;
    }
    const scale=v.scale*w/v.w, left=v.x*w/v.w-.5, top=v.y*h/v.h-.5;
    buf.fill(0);
    for(const i of list){
      const opacity=s.drawableOpacity[i];if(!s.drawableVisible[i]||opacity<.001)continue;
      const p=coords[i],v=s.drawableVertices[i],tex=uv[i],t=meshes.triangles[i];
      for(let n=0;n<v.length;n+=2){p[n]=(v[n]*1024+512)*scale+left;p[n+1]=(768-v[n+1]*1024)*scale+top;}
      for(let j=0;j<t.length;j+=3){
        const a=t[j]*2,b=t[j+1]*2,c=t[j+2]*2;
        const x0=p[a],y0=p[a+1],x1=p[b],y1=p[b+1],x2=p[c],y2=p[c+1];
        const xmin=Math.max(0,Math.ceil(Math.min(x0,x1,x2))),xmax=Math.min(w-1,Math.max(x0,x1,x2));
        const ymin=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),ymax=Math.min(h-1,Math.max(y0,y1,y2));
        const bx=x1-x0,by=y1-y0,cx=x2-x0,cy=y2-y0,det=bx*cy-cx*by;
        if(!det)continue;
        const u0=tex[a],v0=tex[a+1],du=tex[b]-u0,dv=tex[b+1]-v0,eu=tex[c]-u0,ev=tex[c+1]-v0;
        for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
          const l=((x-x0)*cy-(y-y0)*cx)/det,r=((y-y0)*bx-(x-x0)*by)/det;
          if(l<0||r<0||r+l>1)continue;
          const u=Math.max(0,u0+du*l+eu*r),vv=Math.max(0,v0+dv*l+ev*r),ix=u|0,iy=vv|0;
          const k=(iy*side+ix)*4,z=k+4*side,f=u-ix,g=vv-iy,off=4*(y*w+x);
          const aa=(1-f)*(1-g)*pixels[k+3],ab=f*(1-g)*pixels[k+7],ac=(1-f)*g*pixels[z+3],ad=f*g*pixels[z+7];
          const sa=(aa+ab+ac+ad)*opacity;if(sa<.1)continue;
          const ba=buf[off+3]*(1-sa/255),oa=sa+ba;
          for(let q=0;q<3;q++)buf[off+q]=((aa*pixels[k+q]+ab*pixels[k+4+q]+ac*pixels[z+q]+ad*pixels[z+4+q])*opacity+ba*buf[off+q])/oa;
          buf[off+3]=oa;
        }
      }
    }
    ctx.putImageData(out,0,0);
  };
}
