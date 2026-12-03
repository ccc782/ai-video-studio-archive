import QtQuick
import QtQuick.Controls
import GeneralBiz

import VECreator
import FusionUI
import GeneralBizUI
VEBaseButton {
    id: root

    property var defaultColorMap: {
        //分别对应 正常态， 点击态， 禁用态， hover态， 文字正常态， 文字禁用态
        0: [ LVColor.Brand_Primary_Default, LVColor.Brand_Primary_Pressed, LVColor.Brand_Primary_Disabled, LVColor.Brand_Primary_Default, openColorMode ? LVColor.Text_Inverted : LVColor.White0, LVColor.Fill_Button_Level3],
        1: [openColorMode ? LVColor.Fill_TransParency_Block : LVColor.Fill_Button_Level3, LVColor.Alpha20B_Black_020, LVColor.Alpha4W_White_004, openColorMode ? LVColor.Fill_TransParency_Block : LVColor.Fill_Button_Level4, openColorMode ? LVColor.Text_Primary : LVColor.White0, LVColor.Text_Disabled],
        2: [ LVColor.Black4, LVColor.Black0, LVColor.Black4, LVColor.Black4/*LVColor.Black5*/, LVColor.White0, LVColor.Grey1],
        3: [ LVColor.Fill_Button_AI, LVColor.Alpha80W, LVColor.Alpha20W, LVColor.Fill_Button_AI, LVColor.Black00, LVColor.Alpha40B ],
    }

    //只建议修改这两项，宽高自己设置
    property int type: VECType.VETextButton_primary
    property alias title: titleLabel.text

    property bool openColorMode: false
    property color defaultColor: defaultColorMap[type][0]
    property color hoveredColor: defaultColorMap[type][3]
    property color activedColor: defaultColorMap[type][1]
    property color disabledColor: defaultColorMap[type][2]
    
    readonly property alias titleText: titleLabel

    property alias titleFont: titleLabel.font
    property alias titleAlignment: titleLabel.horizontalAlignment
    property alias titleRenderType: titleLabel.renderType

    property color textDefaultColor: defaultColorMap[type][4]
    property color textActivedColor: textDefaultColor
    property color textDisabledColor: defaultColorMap[type][5]
    property bool isLoading: false

    color: root.enabled ? (root.down ? root.activedColor : (root.hovered ? root.hoveredColor : root.defaultColor) ) : root.disabledColor
    radius: 4
    Text {
        id: titleLabel
        anchors {
            verticalCenter: parent.verticalCenter
            horizontalCenter: parent.horizontalCenter
        }

        font: LVFont.ButtonSemibold11
        text: ""
        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: Text.AlignLeft
        elide: Text.ElideRight
        color: root.enabled ? (root.down ? root.textActivedColor : root.textDefaultColor) : root.textDisabledColor
        visible: !isLoading
    }

    Image {
        id: loadingImage
        width: 20
        height: 20
        visible: isLoading
        anchors.centerIn: parent
        source: "qrc:/MaterialPanel/resource/Aigc/aigc_btn_loading.svg"
        sourceSize: Qt.size(width * 2, height * 2)
        z: 99999
    }
    Timer{
        id: loadingTimer
        repeat: true
        running: isLoading
        interval: 200
        onTriggered: {
            let rotation_temp = (loadingImage.rotation + 360 / (1000 / interval)) % 360
            loadingImage.rotation = rotation_temp
        }
    }
    Component.onCompleted: {
        root.width = Math.max(root.width, titleLabel.contentWidth + 12)
    }
}
