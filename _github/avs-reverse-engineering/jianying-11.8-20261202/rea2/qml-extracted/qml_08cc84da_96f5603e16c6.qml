import QtQuick
import QtQuick.Controls
import Agent
import FusionUI
import GeneralBizUI
import VECreator
import Qt5Compat.GraphicalEffects


ChatBaseMessage {
    id: root

    property AgentChatMessageCommerceModel itemModel: null
    isFromAgent: itemModel ? itemModel.isFromAgent : false
    height: mainArea.height + 8
    isValid: itemModel ? itemModel.isValid: false
    isLastInSection: itemModel ? itemModel.isLastInSection : false

    onItemShownOnce: {
        if (itemModel && typeof itemModel.trackCardShow === "function") {
            itemModel.trackCardShow()
        }
    }

    QUIShapeRectangle {
        id: mainArea
        width: Math.min(root.maxChatWidth, contentColumn.width + 20)
        height: contentColumn.height + 20
        color: "#0AFFFFFF"
        leftTopRadius: 12
        rightTopRadius: 12
        rightBottomRadius: root.isFromAgent ? 12 : 4
        leftBottomRadius: root.isFromAgent ? 4 : 12

        Column {
            id: contentColumn
            anchors.top: parent.top
            anchors.topMargin: 10
            anchors.horizontalCenter: parent.horizontalCenter
            width: Math.min(root.maxChatWidth - 20, implicitWidth)
            spacing: 6

            // 标题
            Text {
                id: titleText
                text: root.itemModel ? root.itemModel.title : ""
                color: "#E0E0E0"
                font: LVFont.SubtitleSemibold11
                wrapMode: Text.WordWrap
                width: Math.min(root.maxChatWidth - 20, implicitWidth)
            }

            // 消息内容
            Text {
                id: messageText
                text: root.itemModel ? root.itemModel.message : ""
                color: "#949494"
                font: LVFont.SubtitleRegular11
                wrapMode: Text.WordWrap
                width: Math.min(root.maxChatWidth - 20, implicitWidth)
            }

            // 升级按钮
            Item {
                width: parent.width
                height: 20
                VETextButton {
                    id: upgradeButton
                    height: 20
                    anchors.verticalCenter: parent.verticalCenter
                    anchors.right: parent.right
                    anchors.rightMargin: 10
                    type: VECType.VETextButton_primary
                    defaultColor: LVColor.Main_Solid_Default
                    hoveredColor:  "#33CDD7"
                    activedColor: "#66DAE1"
                    disabledColor: "#114D50"
                    textDefaultColor: LVColor.Transparency_Black_100
                    textDisabledColor: LVColor.Transparency_Black_100
                    titleFont: LVFont.ButtonSemibold11
                    title: root.itemModel ? root.itemModel.buttonText : ""
                    onTitleChanged: {
                        width = upgradeButton.titleText.contentWidth + 12
                    }
                    enabled: root.itemModel ? root.itemModel.clickEnabled : false
                    onClicked: {
                        if (root.itemModel) {
                            root.itemModel.buttonClicked()
                        }
                    }
                }
            }
        }
    }
}
