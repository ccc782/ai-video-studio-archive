precision highp float;
varying vec2 uv0;

uniform sampler2D inputImageTexture;

uniform int baseTexWidth;
uniform int baseTexHeight;
uniform float grid_num;     //-5296155722091309818-474231838744537481639568218765270945213130873693101672696-6868882501921992744

vec4 pixelate_square()
{
    vec2 p = uv0;
    if(baseTexWidth<baseTexHeight)
    {
        float grid_side = float(baseTexWidth)/grid_num;   
        float grid_num_vertical = float(baseTexHeight)/grid_side;
        float y_offset = float(baseTexHeight)-floor(grid_num_vertical)*grid_side;
        p.y -= y_offset*0.5/float(baseTexHeight);
        p.x = floor(p.x*grid_num)/grid_num+0.5/grid_num;
        p.y = floor(p.y*grid_num_vertical)/grid_num_vertical+0.5/grid_num_vertical;
    }
    else
    {
        float grid_side = float(baseTexHeight)/grid_num;   
        float grid_num_horizonal = float(baseTexWidth)/grid_side;
        float x_offset = float(baseTexWidth)-floor(grid_num_horizonal)*grid_side;
        p.x -= x_offset*0.5/float(baseTexWidth);
        p.x = floor(p.x*grid_num_horizonal)/grid_num_horizonal+0.5/grid_num_horizonal;
        p.y = floor(p.y*grid_num)/grid_num+0.5/grid_num;
    }
    vec4 resultColor = texture2D(inputImageTexture, p);
    return resultColor;
}

void main(void) 
{
    vec4 resultColor = pixelate_square();

    gl_FragColor = resultColor;
}
