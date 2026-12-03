precision highp float;
varying vec2 uv0;

uniform sampler2D GrayTex;

uniform float offsetB;
uniform float offsetG;
uniform float horzIntensity;
uniform float vertIntensity;

void main() {
    vec4 color = texture2D(GrayTex, uv0);
    vec2 intensity = vec2(horzIntensity, vertIntensity);
    color.r = texture2D(GrayTex, uv0).r;
    color.b = texture2D(GrayTex, uv0 - offsetB * intensity).b;
    color.g = texture2D(GrayTex, uv0  + offsetG * intensity).g;

  gl_FragColor = color;
  
}
