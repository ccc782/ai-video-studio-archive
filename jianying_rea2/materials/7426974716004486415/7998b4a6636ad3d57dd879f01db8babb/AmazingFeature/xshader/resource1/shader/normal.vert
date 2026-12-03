precision highp float;

attribute vec3 attPosition;
attribute vec2 attUV;
varying vec2 fTexCoord;

void main() {
    gl_Position =  vec4(attPosition,1.0);
    fTexCoord = attUV.xy;
}

// DO_NOT_PATCH_ME