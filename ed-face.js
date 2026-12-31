// Ed's portrait, drawn by the graphics chip: the picture is bent smoothly for
// breathing, head, hand and jaw, and the smoke flows over it.
// Positions are fractions of ed-base.webp, measured from the top left.
(function (root) {
  'use strict';

  var VERTEX = 'attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x,-a.y)*.5+.5;gl_Position=vec4(a,0.,1.);}';
  var FRAGMENT = [
    'precision highp float;',
    'varying vec2 p;uniform sampler2D base,smoke;uniform float t,open,blink,talk;',
    'float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}',
    'float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);',
    ' return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
    'float fbm(vec2 v){return .55*noise(v)+.3*noise(v*2.1)+.15*noise(v*4.3);}',
    'float blob(vec2 q,vec2 c,vec2 r){return 1.-smoothstep(.55,1.25,length((q-c)/r));}',
    'void main(){',
    ' float breath=sin(t*1.35);',
    // whole body: breathing from the bottom edge
    ' vec2 s=(p-vec2(.5,1.))/(1.+.006*breath)+vec2(.5,1.);',
    // shoulders rise and fall
    ' s.y+=.0055*breath*smoothstep(.72,.98,p.y)*smoothstep(.04,.3,abs(p.x-.55));',
    // head and hat turn about the neck
    ' float head=blob(p,vec2(.555,.37),vec2(.34,.34))*(1.-smoothstep(.66,.78,p.y));',
    ' float a=(.016*sin(t*.63)+.007*sin(t*1.7)+talk*.009*sin(t*3.1))*head;',
    ' vec2 neck=vec2(.548,.72),d=s-neck;',
    ' s=neck+vec2(cos(a)*d.x+sin(a)*d.y,-sin(a)*d.x+cos(a)*d.y);',
    ' s+=vec2(.003*sin(t*.41),.003*sin(t*.92)+talk*.0025*sin(t*5.3))*head;',
    // the hand holding the cigar drifts
    ' vec2 hand=vec2(.0035*sin(t*.8),.0065*sin(t*1.1+1.));',
    ' s-=hand*blob(p,vec2(.27,.76),vec2(.2,.2));',
    // jaw: moves below the lip line, fading out towards the chin and cheeks
    ' vec2 m=s;float side=1.-smoothstep(.042,.082,abs(s.x-.544));',
    ' float line=.6215+.0035*(1.-pow((s.x-.544)/.05,2.));',
    ' float drop=open*.015*side;',
    ' float jaw=step(line+drop,s.y)*(1.-smoothstep(.68,.75,s.y));',
    ' s.y-=drop*jaw;',
    ' vec3 c=texture2D(base,s).rgb;',
    ' float gap=step(line,m.y)*(1.-step(line+drop,m.y))*(1.-smoothstep(.7,1.,abs(m.x-.544)/.052));',
    ' c=mix(c,vec3(.03,.035,.05),gap);',
    // eyelids and the light in his eyes
    ' for(int i=0;i<2;i++){',
    '  vec2 e=i==0?vec2(.4645,.4642):vec2(.609,.4642);vec2 q=(s-e)/vec2(.027,.0115);',
    '  float edge=-1.15+2.3*blink;',
    '  float lid=(1.-smoothstep(.8,1.15,length(q)))*(1.-smoothstep(edge-.12,edge+.12,q.y))*step(.02,blink);',
    '  vec3 skin=mix(vec3(.14,.15,.18),vec3(.36,.37,.41),clamp(q.y*.5+.55,0.,1.));',
    '  skin*=1.-.65*(1.-smoothstep(0.,.28,abs(q.y-edge)));',
    '  c=mix(c,skin,lid);',
    '  c+=vec3(.12,.55,.95)*exp(-dot(q,q)*1.6)*(.16+.09*sin(t*1.9)+talk*.2*(.5+.5*sin(t*7.)))*(1.-blink);',
    ' }',
    // ember
    ' vec2 tip=vec2(.274,.634)+hand;',
    ' c+=vec3(1.,.45,.08)*exp(-dot((p-tip)/vec2(.022,.018),(p-tip)/vec2(.022,.018)))*(.25+.45*fbm(vec2(t*2.3,3.)));',
    // painted smoke, carried upwards by moving noise
    ' float h=max(0.,tip.y-p.y),grow=smoothstep(0.,.3,h);',
    ' vec2 w=vec2(fbm(vec2(p.x*7.,p.y*7.+t*.6))-.5,fbm(vec2(p.x*7.+9.,p.y*7.+t*.55))-.5);',
    ' w.x=w.x*.085*grow+sin(h*24.-t*2.2)*.014*grow;w.y*=.045*grow;',
    ' float body=texture2D(smoke,p-w-hand*(1.-grow)).a;',
    ' body*=.62+.75*fbm(vec2(p.x*11.-t*.12,p.y*9.+t*.75));',
    // fresh wisps leaving the tip
    ' float path=tip.x+sin(h*17.-t*1.8)*.085*h+(noise(vec2(h*9.-t*.9,1.))-.5)*.09*h;',
    ' float wide=.006+h*.085;',
    ' float wisp=exp(-pow((p.x-path)/wide,2.))*smoothstep(0.,.025,h)*(1.-smoothstep(.28,.55,h));',
    ' wisp*=smoothstep(.28,.85,fbm(vec2(p.x*16.,p.y*13.+t*1.3)));',
    ' float haze=clamp(body*.95+wisp*.75,0.,1.)*step(p.y,tip.y+.005);',
    ' c=mix(c,vec3(.80,.83,.88),haze*.82);',
    ' gl_FragColor=vec4(c,1.);',
    '}'].join('\n');

  // Returns { draw(state), destroy() }, or null where this is not possible.
  function create(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    var program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (part) {
      var shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var at = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    var uniform = {};
    ['t', 'open', 'blink', 'talk', 'base', 'smoke'].forEach(function (n) { uniform[n] = gl.getUniformLocation(program, n); });
    gl.uniform1i(uniform.base, 0);
    gl.uniform1i(uniform.smoke, 1);

    var loaded = 0;
    ['ed-base.webp', 'ed-smoke.webp'].forEach(function (src, unit) {
      var image = new Image();
      image.onload = function () {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (k) { gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); });
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        loaded++;
      };
      image.src = src;
    });

    return {
      draw: function (state) {
        if (loaded < 2) return;
        gl.uniform1f(uniform.t, state.t);
        gl.uniform1f(uniform.open, state.open);
        gl.uniform1f(uniform.blink, state.blink);
        gl.uniform1f(uniform.talk, state.talk);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        canvas.style.opacity = 1;
      },
      // Phones allow only a few of these at once, so give it back.
      destroy: function () {
        var lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    };
  }

  root.EdFace = { create: create };
})(this);
