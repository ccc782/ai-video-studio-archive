precision highp float;
varying vec2 uv0;

uniform sampler2D inputImageTexture;
uniform float filterIntensity;

void main() {
  vec4 color = texture2D(inputImageTexture, uv0);
  float gray = dot(vec3(0.299, 0.587, 0.114), color.rgb);
  gl_FragColor = vec4(vec3(gray), 1.0);
  gl_FragColor = mix(color, gl_FragColor, filterIntensity);
  gl_FragColor.a = color.a;
}
