precision lowp float;
varying highp vec2 uv0;
uniform sampler2D u_albedo;
uniform sampler2D inputTex;
uniform sampler2D u_Texture;
uniform sampler2D faceTexture;
uniform sampler2D skinTexture;
uniform float u_opacity;
void main()
{
    vec4 inputCol = texture2D(inputTex, uv0);
    vec4 Facemask = texture2D(faceTexture, uv0);
    vec4 skinMask = texture2D(skinTexture, vec2(uv0.x,1.0 - uv0.y));
    vec4 sucaiCol = texture2D(u_Texture, uv0);
    vec4 resultCol = mix(inputCol,sucaiCol,skinMask.a * u_opacity);
    vec4 finalCol = mix(resultCol,inputCol,Facemask.r);
    gl_FragColor  =   finalCol;
    // gl_FragColor = vec4(skinMask.aaa,1.0);
}
