5import QtQuick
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

    textNormalColor: LVColor.Alpha60W
    textDisabledColor: LVColor.Alpha10W

    normalColor: LVColor.Black5
    pressedColor: LVColor.Black1

    maskNormalColor: LVColor.Clear
    maskHoveredColor: LVColor.Alpha8W
    maskPressedColor: LVColor.Clear
    maskSelectedColor: LVColor.Clear
    maskDisabledColor: LVColor.Clear
}

