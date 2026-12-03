aimport QtQuick
import GeneralBiz
import FusionUI
import Material

import VECreator

Rectangle {
    id: root
    property VETabEffectGridModel viewModel: null
    x: 0
    y: 0
    width: parent ? parent.width : 0
    height: parent? parent.height : 0

    color: LVColor.Clear

    signal titleClicked()

    MouseArea {
        anchors.fill: root
        hoverEnabled: true

        onEntered: {
            if(viewModel) {
                viewModel.titleEnter()
            }
        }
        onClicked: {
            root.titleClicked()
        }
    }

    Row {
        spacing: 4
        anchors {
            left: root.left
            right: root.right
            top: root.top
            topMargin: 8
            bottom: underLine.top
            bottomMargin: 2
        }
        Text {
            height: 16
            text: viewModel?viewModel.title:"unknow"
            color: LVColor.Grey1
            font: LVFont.OverlineRegular10
            elide: Text.ElideMiddle
            textFormat: Text.PlainText
            verticalAlignment: Text.AlignVCenter
        }
        // 折叠展开图标
        Image {
            id: folderIcon
            width: 16
            height: 16
            sourceSize.width: width
            sourceSize.height: height
            fillMode: Image.PreserveAspectFit
            source: viewModel.foldStatus ? "qrc:/GeneralBizUI/resources/controls/combobox/upBtnTool.svg" : "qrc:/GeneralBizUI/resources/controls/combobox/dnBtnTool.svg"
            MouseArea {
                anchors.fill: folderIcon
                onClicked: {
                    if(viewModel) {
                        viewModel.foldStatus = !viewModel.foldStatus
                    }
                }
            }
        }
    }
    
    // 下划线
    Rectangle {
        id: underLine
        color: LVColor.Line_Level2
        height: 1
        anchors {
            left: root.left
            right: root.right
            rightMargin: 10
            bottom: root.bottom
            bottomMargin: 4
        }
    }
}
