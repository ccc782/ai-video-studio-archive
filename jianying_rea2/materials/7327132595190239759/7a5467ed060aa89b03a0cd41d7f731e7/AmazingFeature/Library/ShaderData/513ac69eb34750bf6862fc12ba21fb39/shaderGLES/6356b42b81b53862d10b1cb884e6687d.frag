#define AE_USE_DIR_SOFTSHADOW_PCF_OLD tmp_value
precision highp float;

varying highp vec2 uv0;

uniform sampler2D mainTex;
uniform vec4 u_ScreenParams;
uniform vec2 bulge_radius;
uniform vec2 bulge_center;
uniform float bulge_height;
uniform float cone_radius;
uniform float pinning;

/**
 * @description: bulge effect
 * @param {vec2} i_uv   
 * @param {vec2} _radius            : horizonal and vertical radius
 * @param {vec2} _center            : bulge center
 * @param {float} _height           : bulge height
 * @param {float} _taper_radius     : taper radius
 * @param {float} _pinning          : pin all edges
 * @param {vec2} screensize         : width and height of inputtexture
 * @param {out vec2} o_uv
 * @return {*}
 */
void BulgeEffect(vec2 i_uv, vec2 _radius, vec2 _center, float _height, float _taper_radius, 
                 float _pinning, vec2 screensize, out vec2 o_uv)
{    
    // get ellipse mask
    vec2 uv1 = i_uv;
    uv1 -= 0.5;
    uv1 += _center;
    uv1 *= 2.;
    uv1 *= 1./_radius;
    float d = length(uv1);
    d = 1.-d;
    d = clamp(0., 1., d);

    // bulge uv
    vec2 uv2 = i_uv;
    uv2 -= 0.5;

    float cone = clamp(0., 1., _taper_radius);
    d = smoothstep(pow(cone, 2.)-0.001, pow(cone, 0.5)+0.001, d) * d;

    float pinning_mask = 1.;
    if(_pinning > 0.5){
        vec2 pinning_space = vec2(0.01*screensize.x/screensize.y, 0.01);
        pinning_mask = min(pinning_mask, smoothstep(pinning_space.x, pinning_space.x*5., uv0.x));
        pinning_mask = min(pinning_mask, smoothstep(1.-pinning_space.x, 1.-pinning_space.x*5., uv0.x));
        pinning_mask = min(pinning_mask, smoothstep(pinning_space.y, pinning_space.y*5., uv0.y));
        pinning_mask = min(pinning_mask, smoothstep(1.-pinning_space.y, 1.-pinning_space.y*5., uv0.y));
    }

    o_uv = uv2;
    o_uv += uv2 * (2. - length(uv2))*mix(0., -_height, pow(pinning_mask*d, 0.5));
    o_uv += 0.5;
}

void main()
{
    vec2 o_uv=vec2(0);
    BulgeEffect(uv0, bulge_radius, bulge_center, bulge_height, cone_radius, pinning, u_ScreenParams.xy, o_uv);
    vec4 res = texture2D(mainTex, o_uv);
    gl_FragColor = res;
}
