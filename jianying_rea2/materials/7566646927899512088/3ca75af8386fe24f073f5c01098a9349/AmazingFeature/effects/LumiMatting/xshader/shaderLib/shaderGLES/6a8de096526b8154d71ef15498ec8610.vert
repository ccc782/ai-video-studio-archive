
varying vec2 fTexCoord;
attribute vec2 a_texcoord0;
varying vec4 screenPos;
attribute vec3 a_position;
varying float dist;

void main()
{
    fTexCoord.x = a_texcoord0.x;
    fTexCoord.y = 1.0 - a_texcoord0.y;
    screenPos = vec4(a_position.xy, 0.0, 1.0);
    gl_Position = screenPos;
    dist = a_position.z;
}

