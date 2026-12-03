import QtQuick
import GeneralBiz

import VECreator
import GeneralBizUI
import FusionUI
BaseButton {
    id: root

    width: 100
    height: 32
    radius: 4
    text: ""
    font: LVFont.SubtitleRegular12

    textNormalColor: LVColor.Text_Primary
    textDisabledColor: LVColor.Alpha10W

    normalColor: LVColor.Clear

    maskNormalColor: LVColor.Clear
    maskHoveredColor: LVColor.Alpha8W
    maskPressedColor: LVColor.Alpha20B
    maskSelectedColor: LVColor.Alpha20B
    maskDisabledColor: LVColor.Clear

    borderWidth: 1

    borderColor: LVColor.Alpha40W
    borderHoveredColor: LVColor.Alpha40W
    borderPressedColor: LVColor.Alpha40W
    borderSelectedColor: LVColor.Alpha40W
    borderDisabledColor: LVColor.Alpha10W
}

