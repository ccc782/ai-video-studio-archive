
import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import FunctionPanel
import VECreator

import GeneralBizUI
Item {
    id: root

    readonly property real rowHeight: 22
    readonly property real rowSlideHeight: 26
    readonly property real rowSpacing: 16
    readonly property real defaultLineSpace: 0.4
    property TCTextEditStyleSettingSubViewModel baseViewModel
    property real rightMargin: 12
    property real labelWidth: 70
    property bool keyFrameVisible: false
    
    width: parent.width
    height: rowSlideHeight
    
    Connections {
        target: baseViewModel

        function onLineSpacingChanged() {
            var value = baseViewModel.lineSpacing * 20
            if (value !== lineSpacingSlider.curValue) {
                lineSpacingSlider.curValue = value
            }

            if (baseViewModel.isMultiSelect && baseViewModel.isLineSpacingMixed()) {
                lineSpacingSlider.isMix = true
                lineSpacingSlider.curValue = 0
            } else {
                lineSpacingSlider.isMix = false
            }
        }
    }

    Label {
        id: lineSpacingLabel
        width: labelWidth
        height: parent.height
        horizontalAlignment: Label.AlignLeft
        verticalAlignment: Label.AlignVCenter

        anchors {
            left: parent.left
            top: parent.top
        }
        color: LVColor.Text_Primary
        font: LVFont.ButtonRegular11
        text: i18n.tr("line_spacing_pc_ugc")
        opacity: 1

        elide: Text.ElideRight

        LVToolTip {
            anchors.fill: parent
            visible: parent.truncated
            text: parent.text
        }

        MouseArea{
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            enabled: true
            onDoubleClicked: {
                if(!lineSpacingSlider && lineSpacingSlider.curValue === defaultLineSpace)
                    return
                baseViewModel.acceptLineSpacing(defaultLineSpace / 20)
            }
        }
    }

    VESpinBoxSlider {
        id: lineSpacingSlider
        width: parent.width ///- lineSpacingLabel.width
        height: root.rowHeight
        curValue: 2
        minValue: -10
        maxValue: 100
        maxEditValue: 100
        minEditValue: -10
        alignmentLimit:false
        separateEditLimit:true
        textInputDecimals: 0
        sliderType: VESpinBoxSlider.SliderType.Normal
        throttleInterval: 30

        anchors {
            left: lineSpacingLabel.right
            right: root.keyFrameVisible ? transparentKeyFrameFlag.left : parent.right
            verticalCenter: parent.verticalCenter
            rightMargin: root.rightMargin
        }

        onValueChanged: {
            baseViewModel.lineSpacing = lineSpacingSlider.curValue / 20
        }
        onAccepted: {
            baseViewModel.acceptLineSpacing(lineSpacingSlider.curValue / 20)
        }
    }

    VEKeyFrame {
        id: transparentKeyFrameFlag
        anchors {
            verticalCenter: fontSizeLabel.verticalCenter
            right: parent.right
        }
        keyFrameEnabled: false
        visible: root.keyFrameVisible
    }
}


       
