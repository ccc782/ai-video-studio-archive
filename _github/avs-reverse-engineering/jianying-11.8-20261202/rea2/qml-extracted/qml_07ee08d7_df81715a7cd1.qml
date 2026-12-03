	`import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import FusionUI
import HomeScene
import Update

import VECreator
import GeneralBizUI

LVWindow {
    id: root
    
    property string contentString: ""
    property string confirmTitle: i18n.tr("pc_i_see_web")
    
    readonly property real contentMargin: 20

    fixedHeight: 280
    fixedWidth: 338
    modality: Qt.ApplicationModal
    title: i18n.tr("pc_notice")
    showMinBtn: false
    interceptClose: true

    LVWindow.TitleBar {
        id: titleBar
    }

    Item {
        id: content
        anchors {
            fill: parent
            topMargin: titleBar.height + contentMargin
            bottomMargin: contentMargin
            leftMargin: contentMargin
            rightMargin: contentMargin
        }
        
        VEFlickable {
            id: flickableView
            anchors {
                left: parent.left
                right: parent.right
                top: parent.top
                bottom: confirmButton.top
                bottomMargin: 16
            }
            clip: true
            flickableDirection: Flickable.VerticalFlick
            contentHeight: contentText.height
            
            ColumnLayout {
                // NOTE: 预留滚动条宽度
                width: flickableView.width - 20

                Text {
                    id: contentText
                    Layout.fillWidth: true
                    Layout.preferredHeight: implicitHeight

                    text: contentString
                    textFormat: Text.RichText
                    wrapMode: Text.Wrap
                    font: LVFont.SubtitleRegular12
                    color: LVColor.Text_Secondary
                    onLinkActivated: function (link) {
                        Qt.openUrlExternally(link)
                    }
                }
            }
        }
        
        VETextButton {
            id: confirmButton
            
            anchors {
                left: parent.left
                right: parent.right
                bottom: parent.bottom
            }
            height: 28
            
            title: confirmTitle
            
            onClicked: {
                root.close()
            }
        }
    }
}
