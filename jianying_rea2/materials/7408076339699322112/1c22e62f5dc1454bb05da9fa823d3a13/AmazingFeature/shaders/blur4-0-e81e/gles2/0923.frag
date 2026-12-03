precision mediump float;

varying highp vec2 uv0;

uniform sampler2D inputTexture;
uniform sampler2D skinmaskTexture;
uniform float valueFactor;

uniform float widthOffset;
uniform float heightOffset;


vec4 processing_1pixel(vec4 sum_value, float center_gray, vec2 coor) {
    lowp vec3 tmp_color = texture2D(inputTexture, coor).rgb;
    lowp float tmp_value_dis = tmp_color.g - center_gray;
    tmp_value_dis = 1. - min(tmp_value_dis * tmp_value_dis * valueFactor, 1.);
    sum_value.xyz += tmp_color * tmp_value_dis;
    sum_value.w += tmp_value_dis;
    return sum_value;
}

void main(void)
{
    lowp vec3 centerColor = texture2D(inputTexture, uv0).rgb;
    lowp float skinArea = texture2D(skinmaskTexture, uv0).a;
    
    lowp vec3 resColor = centerColor;

    if (skinArea > 0.1) {
        highp float combined_scales[3];
        combined_scales[0] = 0.6 * 1.0;
        combined_scales[1] = 0.6 * 2.0;
        combined_scales[2] = 1.0 * 4.0;

        vec2 unit_uv = 0.45 * vec2(widthOffset, heightOffset);
        lowp float center_gray = centerColor.g;
        mediump vec4 sum_value = vec4(0., 0., 0., 0.); 

        
        for (int i = 0; i < 3; i++) {
            highp vec2 scaled_uv = combined_scales[i] * unit_uv;

            // Horizontal vector: sample left and right.
            highp vec2 textureShift0 = scaled_uv * vec2(5.0, 0.0);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + textureShift0);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 - textureShift0);

            // Vertical vector: sample up and down.
            highp vec2 textureShift1 = scaled_uv * vec2(0.0, 5.0);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + textureShift1);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 - textureShift1);

            // Diagonal vector: sample in all 4 diagonal directions.
            highp vec2 textureShift2 = scaled_uv * vec2(3.0, 4.0);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + textureShift2);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 - textureShift2);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + vec2(-textureShift2.x, textureShift2.y));
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + vec2(textureShift2.x, -textureShift2.y));

            highp vec2 textureShift3 = scaled_uv * vec2(4.0, 3.0);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + textureShift3);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 - textureShift3);
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + vec2(-textureShift3.x, textureShift3.y));
            sum_value = processing_1pixel(sum_value, center_gray, uv0 + vec2(textureShift3.x, -textureShift3.y));
        }

        sum_value.xyz += centerColor;
        sum_value.w += 1.0;

        resColor =  sum_value.xyz / sum_value.w;
    }
    
    gl_FragColor = vec4(resColor, 1.0);
}
