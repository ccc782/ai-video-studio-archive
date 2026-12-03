+import QtQuick
import FusionUI
import MaterialPanel
import FunctionPanel

import VECreator
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBizUI

QUIShapeRectangle {
    id: root
    height: 20
    property alias categoryListModel: categoryRepeater.model
    property var currentKey: ""
    
    signal tabClicked()
    
    ListModel {
        id: categoryModel
    }
    
    ColumnLayout {
        Flow {
            id: categoryFlow
            spacing: 10
            width: undefined
            height: 24

            Repeater {
                id: categoryRepeater

                delegate: QUIButton {
                    property bool indexChecked: root.currentKey === key
                    checkable: true
                    hoverEnabled: true
                    disabledMaskColor: Qt.rgba(39.0 / 255, 39.0 / 255, 42.0 / 255, 0.9)
                    defaultColor: indexChecked ? LVColor.Fill_Button_Level3 : LVColor.Transparency_White_006
                    height: 24
                    radius: 25
                    titleFont: LVFont.SubtitleSemibold11
                    textDefaultColor: indexChecked ? LVColor.Text_Primary : LVColor.Text_Tertiary
                    //textActivedColor: Qt.rgba(250, 250, 250, 1)
                    hoveredMaskColor:indexChecked? LVColor.Fill_Button_Level3 : LVColor.Transparency_White_012
                    activedMaskColor: LVColor.Transparency_Black_010
                    title: name
                    textLeftMargin: 12
                    textRightMargin: 12
                    isTextWrap: false

                    onClicked: {
                        root.currentKey = key
                        root.tabClicked()
                    }
                }
            }
        }
    }
}
