precision highp float;

attribute vec3 attPosition;
attribute vec2 attUV;
varying vec2 fTexCoord;

uniform vec3 move_info;
uniform vec3 scale_info;
uniform vec3 rotation_info;

uniform vec2 u_ScreenParams;

const float PI = 3.1415926;

mat4 Translational(vec3 translational)
{
    return mat4(1.0, 0.0, 0.0, 0.,
        0.0, 1.0, 0.0, 0.0,
        0.0, 0.0, 1.0, 0.,
        translational.x, translational.y, translational.z, 1.0);
}

mat4 Scale(vec3 scale)
{
    return mat4(scale.x, 0.0, 0.0, 0.0,
        0.0, scale.y, 0.0, 0.0,
        0.0, 0.0, scale.z, 0.0,
        0.0, 0.0, 0.0, 1.0);
}
mat4 Rotation(vec3 rotation)
{
    float radX = radians(rotation.x);
    float radY = radians(rotation.y);
    float radZ = radians(rotation.z);
    float sinX = sin(radX);
    float cosX = cos(radX);
    float sinY = sin(radY);
    float cosY = cos(radY);
    float sinZ = sin(radZ);
    float cosZ = cos(radZ);

    return mat4(
        cosY*cosZ, cosX*sinZ+sinX * sinY*cosZ, sinX*sinZ - cosX * sinY*cosZ,0.0,
        -cosY*sinZ, cosX*cosZ - sinX * sinY*sinZ, sinX*cosZ + cosX * sinY*sinZ,0.0,
        sinY, -sinX * cosY, cosX*cosY,0.0,
        0.0, 0.0, 0.0,1.0
    );
}

mat4 Projection_Matrix(){
    float fovy = 60.;
    float cot = 1./tan(fovy*0.5/180.*PI);
    float near = 0.1;
    float far = 1000.;
    float aspect = u_ScreenParams.x/u_ScreenParams.y;
    return mat4(
        cot/(aspect+0.000001),   0.0,   0.0,                       0.0,
        0.0,            cot, 0,                       0.0,
        0.0,            0.0,   -(far+near)/(far-near),  -1.0,
        0.0,            0.0,   -2.*near*far/(far-near), 0.0
    );

}

void main() {
    mat4 u_Model = Translational(move_info) * Rotation(rotation_info) * Scale(scale_info);
    mat4 proj_matrix = Projection_Matrix();
    gl_Position = proj_matrix * u_Model * vec4(attPosition,1.0);
    fTexCoord = attUV.xy;
    fTexCoord.y = fTexCoord.y;
}
