/import QtQuick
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
    font: LVFont.ButtonSemibold11

    textNormalColor: LVColor.Text_Primary
    textDisabledColor: LVColor.Alpha40W

    normalColor: LVColor.Brand_Primary_Default

    maskNormalColor: LVColor.Clear
    maskHoveredColor: LVColor.Alpha8W
    maskPressedColor: LVColor.Alpha20B
    maskSelectedColor: LVColor.Alpha20B
    maskDisabledColor: LVColor.Alpha10W
}

