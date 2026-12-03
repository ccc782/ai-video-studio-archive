precision highp float;
varying highp vec2 uv0;
uniform sampler2D inputTexture;
uniform float light_intensity;
uniform float light_radius;
uniform float light_warpSoftness;
uniform float light_colorSource;
uniform float light_enhance;
uniform vec2 light_coordinate;
uniform float scale;
uniform float light_shape;
uniform float light_direction;
uniform float light_transferMode;
uniform vec3 light_color;
uniform float scale_degree;

const vec2 center = vec2(0.5,0.5);
const float focallength = 0.57;
// for diversion model
const float divPar_k1 = 0.849;
const float divPar_k2 = 0.269;
const float divPar_k3 = -0.128;
const float PI = 3.1415926;


float uvProtect(vec2 uv)
{
    return step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
}
vec2 zoomFunc(vec2 uv, vec2 coordinate, float zoomIntensity)
{
    vec2 ratio = vec2(scale, 1.);
    // vec2 uv = uv;
    for (int i=0;i<16;i++)
    {
        uv = (uv - coordinate) * ratio;
        float d = length(uv * 2.0);
        uv = uv * pow(pow(d, 1.2) + 1.0, -pow(zoomIntensity * 0.0059375, 3.0));
        uv/=ratio;
        uv +=coordinate;
    }
    return uv;
}

vec2 diversion_warp(vec2 uv, vec2 coordinate, float light_radius)
{
    vec2 ratio = vec2(scale, 1.);
    vec2 norm_xy = (uv - coordinate) * ratio / focallength;
    float norm_x = norm_xy.x;
    float norm_y = norm_xy.y;
    float r_square = norm_x*norm_x + norm_y*norm_y;
    float r_fourth = r_square * r_square;
    float r_sixth = r_square * r_fourth;
    float  k_ratio = 1. + divPar_k1 * r_square + divPar_k2 * r_fourth + divPar_k3 *r_sixth;
    
    if (light_radius < 220.0)
    {
        float softness = light_radius*pow((1.0-light_warpSoftness/100.0), 5.0);
        vec2 dis_uv = norm_xy /k_ratio * focallength * 2.5 * softness  + coordinate;
        return zoomFunc(dis_uv, coordinate, 220.0 - light_radius);
    }
    else 
    {
       vec2 dis_uv = norm_xy /k_ratio * focallength * 2.5 *(1.0 + (light_radius - 220.0)/ 500.0) + coordinate; 
       return dis_uv;
    }
} 

float whichSideOfLine (float k, float b, vec2 c)
{
    if ((c.y - k * c.x -b) <=0.)
        return -1.0;
    else
        return 1.0;
}

vec2 square_warp(vec2 uv, vec2 coordinate,float degree, float light_radius)
{
    float distance;
    float k;
    float k_ver;
    degree = 90. - mod(degree, 90.);
    float tri_index;
    // find the point belong to which quadrant (left-top to right-top) tri_index from 1 to 4.
    if(degree == 45. )
    {
        if (uv.x <= coordinate.x && uv.y >= coordinate.y) //left-top
            tri_index = 1.0;
        else if (uv.x <= coordinate.x && uv.y <= coordinate.y) //left-bottom
            tri_index = 2.0;
        else if (uv.x >= coordinate.x && uv.y <= coordinate.y) //right-bottom
            tri_index = 3.0;
        else 
            tri_index = 4.0;//right top
    } 
    else 
    {
        k = tan((degree+45.) /180.0 *PI);
        k_ver = -1.0 /k;
        
        float b_plus, b_minus;

        float k_minus = (k <0.)?k:k_ver;
        //float k_minus = k;
        float k_plus = -1.0 / k_minus;
        b_plus = coordinate.y - k_plus* coordinate.x;
        b_minus = coordinate.y - k_minus * coordinate.x;
        float side_minus, side_plus;
        side_minus = whichSideOfLine(k_minus,b_minus,uv);
        side_plus = whichSideOfLine(k_plus,b_plus,uv);
        if (side_minus >=0. && side_plus >=0.)
            tri_index = 1.0;
        else if (side_plus >=0. && side_minus <=0.)
            tri_index = 2.0;
        else if (side_plus <=0. && side_minus <=0.)
            tri_index = 3.0;
        else 
            tri_index = 4.0;
    }
    // find the distance for each point
    if (degree == 0.)
    {
        if (tri_index ==1.)
            distance = uv.y - coordinate.y;
        else if (tri_index == 2.)
            distance = coordinate.x - uv.x;
        else if (tri_index == 3.)
            distance = coordinate.y - uv.y;
        else 
            distance = uv.x - coordinate.x;
    }
    else
    {
        
        k = tan(degree /180.0 *PI);
        k_ver = -1.0 /k;
        float b_plus, b_minus;
        float k_plus = k;
        float k_minus = k_ver;

        b_plus = coordinate.y - k* coordinate.x;
        b_minus = coordinate.y - k_minus * coordinate.x;
        if (degree <=45.)
        {
            if (tri_index == 1. || tri_index ==3.)
                distance = abs(uv.y - k_plus *uv.x -b_plus) /sqrt(1. + k_plus*k_plus); 
            else 
                distance = abs(uv.y - k_minus *uv.x -b_minus) /sqrt(1. + k_minus*k_minus); 
        }
        else if (45.< degree && degree <=90.)
        {
           if (tri_index == 2. || tri_index ==4.)
                distance = abs(uv.y - k_plus *uv.x -b_plus) /sqrt(1. + k_plus*k_plus); 
            else 
                distance = abs(uv.y - k_minus *uv.x -b_minus) /sqrt(1. + k_minus*k_minus);  
        }
    }
   

    vec2 ratio = vec2(scale, 1.);
    vec2 dir = (uv - coordinate) * ratio;
    //vec2 dir = uv - coordinate;
    vec2 new_scale = 3. / (1.0 +2.0* distance) * dir / ratio  + coordinate;
    vec2 newuv = zoomFunc(new_scale, coordinate,220.0 - light_radius);
    return newuv;
}

float generateRoundSpotLight(vec2 coordinate, float _radius, float _waprSoftness)
{
    vec2 ratio = vec2(scale, 1.);
    vec2 uv = (uv0 - coordinate) * ratio;
    float d = length(uv);
    float circle_radius = _radius /2000.0;

    float sigma = circle_radius*10.0;
    d = max(d - circle_radius, -0.98);
    float res = 1.0/max(1.0+d*(0.5/max(circle_radius,0.0001)), 0.0001) * (1.0-_waprSoftness/120.0) * light_intensity;
    return clamp(res, -255.0, 255.0);
}

void main()
{
    vec4 oriColor = texture2D(inputTexture, uv0);
    vec2 ratio = vec2(scale, 1.);
    vec2 dis_uv = uv0;
    if (light_shape < 0.5) {
        dis_uv = diversion_warp(uv0, light_coordinate, light_radius);
    } else {
        dis_uv = square_warp(uv0, light_coordinate, scale_degree, light_radius);
    }
    vec4 tmpColor = texture2D(inputTexture, dis_uv) * uvProtect(dis_uv);
    float tmpSpot = generateRoundSpotLight(light_coordinate,light_radius,light_warpSoftness);

    if (light_enhance < 0.5)
    {
        tmpSpot = clamp(tmpSpot, 0.0, 1.0);
    }
    if (light_colorSource < 0.5)
    {
        tmpColor.rgb = tmpSpot*light_color;
    }
    else
    {
        tmpColor = tmpSpot*tmpColor;
    }

    if (light_transferMode < 0.5)
    {
        gl_FragColor = tmpColor;
    }
    else if(light_transferMode < 1.5)
    {
        gl_FragColor = tmpColor + oriColor;
    }
    else if(light_transferMode < 2.5)
    {
        gl_FragColor = max(tmpColor, oriColor);
    }
    else if(light_transferMode < 3.5)
    {
        gl_FragColor = (1.0 - (1.0 - tmpColor) * (1.0 - oriColor));
    }
    else
    {
        gl_FragColor = tmpColor;
    }
}
