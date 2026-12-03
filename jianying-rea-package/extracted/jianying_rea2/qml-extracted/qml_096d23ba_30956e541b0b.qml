simport QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import Qt5Compat.GraphicalEffects
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene
import Purchase

import VECreator
import account_service
import PopupWndMgr
import GeneralBizUI
import SceneManager
import VipBiz

Item {
    id: root
    property MainTitleSubscribeViewModel viewModel: MainTitleSubscribeViewModel{}

    property string btnText: viewModel.btnText
    property color btnFontColor: viewModel.btnFontColor
    property color btnBgColor: viewModel.btnBgColor
    property color btnBgHoverColor: viewModel.btnBgHoverColor
    property string btnBgUrl: viewModel.btnBgUrl
    property string iconUrl: viewModel.iconUrl
    property size iconSize: viewModel.iconSize
    property bool iconVisible: viewModel.iconVisible
    property bool btnTextVisible: viewModel.btnTextVisible
    property bool vipGradientBgVisible: viewModel.vipGradientBgVisible
    property bool contentVisible: viewModel.contentVisible
    readonly property bool visualContentVisible: root.contentVisible
                                                 && (root.btnTextVisible
                                                     || (root.iconVisible && iconImg.status === Image.Ready))
    property bool containsMouse: false

    width: CAPCUT ? contentBtn.width : (contentBtn.width > 55 ? contentBtn.width : 55)
    height: 22
    enabled: root.visualContentVisible

    function getBtnSchema(){
        return root.viewModel.getLink()
    }

    AbstractButton {
        id: contentBtn
        width: contentRow.implicitWidth
        height: root.height
        visible: root.visualContentVisible

        Rectangle {
            anchors.fill: parent
            radius: 6
            z: -100
            color: LVColor.Clear

            Rectangle {
                id: backgroundColor
                anchors.fill: parent
                radius: 6
                color: root.containsMouse ? root.btnBgHoverColor : root.btnBgColor
                visible: !backgroundImage.visible && !ccProImageBackgroud.visible
            }

            EMRoundedImage {
                id: backgroundImage
                anchors.fill: parent
                radius: 6
                visible: backgroundImageContent.status === Image.Ready && !ccProImageBackgroud.visible
                contentImage: Image {
                    id: backgroundImageContent
                    anchors.fill: parent
                    source: btnBgUrl
                }
            }

            // 会员的渐变色背景，
            // 这里同时支持国内VIP主题、海外VIP主题和海外SVIP主题色配置，后续可以根据需要更新Vimo资源位下发配置打开
            VipBrandGradientColor {
                id: ccProImageBackgroud
                visible: root.vipGradientBgVisible
                anchors.fill: parent
                radius: 6
            }
        }

        MouseArea{
            anchors.fill: parent
            onClicked: root.clicked(mouse, root.viewModel.getLink())
            hoverEnabled: true
            propagateComposedEvents: true
        }
        RowLayout {
            id: contentRow
            height: parent.height
            spacing: 0

            Item {
                Layout.preferredWidth: 8
            }
            
            Image {
                id: iconImg
                source: iconUrl
                Layout.preferredWidth: iconSize.width
                Layout.preferredHeight: iconSize.height
                width: iconSize.width
                height: iconSize.height
                sourceSize: Qt.size(width * 2, height * 2)
                visible: root.iconVisible
                opacity: status === Image.Ready ? 1 : 0
                Layout.alignment: Qt.AlignVCenter
            }

            HomeUserSubscribeScrollText {
                height: 14
                Layout.preferredWidth: Math.min(textWidth, 140)
                color: btnFontColor
                font: LVFont.ButtonSemibold11
                horizontalAlignment: Text.AlignLeft
                text: root.btnText
                isHovered: root.containsMouse
				visible: root.btnTextVisible
            }

            Item {
                Layout.preferredWidth: 8
            }
        }
    }
}
