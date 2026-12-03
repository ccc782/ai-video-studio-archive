precision highp float;
varying vec2 uv0;
uniform sampler2D mainTexture;
uniform sampler2D inputTex;
uniform float isBlackValue;
uniform float blackSmooth;
uniform float emoBlack;


void main(void)
{
  vec4 resultColor = texture2D(mainTexture, uv0);
  vec4 inputCol = texture2D(inputTex, uv0);


  resultColor.rgb = mix(resultColor.rgb, vec3(0.) ,blackSmooth);

  gl_FragColor = 1. - (1. - resultColor) * (1. - inputCol);
}
