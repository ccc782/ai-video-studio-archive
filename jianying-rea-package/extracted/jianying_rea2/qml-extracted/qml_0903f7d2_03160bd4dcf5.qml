	}import QtQml
import QtQuick
import QtQuick.Controls
import QtQuick.Window
import GeneralBiz
import FusionUI
import HomeScene

import VECreator

import TemplatePublish
import GeneralBizUI
Item {
    id: root
    signal signalClickSugKey(var strKey)
    property var keyWordMaxShowItem: 9
    property var keyWordItemHeight: 27
    property var commonMargin: 4
    property TemplatePublishSettingViewModel viewModel: null
    height: keysListView.height
    VEListView {
        id: keysListView
        anchors{
            left: parent.left
            right: parent.right
            top: parent.top
        }
        boundsBehavior: Flickable.StopAtBounds
        anchors.margins: root.commonMargin
        //visible: root.searchKeywords.length > 0
        model: viewModel?viewModel.topicSugWords:[]
        clip: true
        height:(keysListView.model.length>root.keyWordMaxShowItem?root.keyWordMaxShowItem:keysListView.model.length)*root.keyWordItemHeight+2*root.commonMargin
        delegate: Item {
            width: parent.width
            height: root.keyWordItemHeight
            property var isCurItem: ListView.isCurrentItem
            property color bgColor: isCurItem?LVColor.White0A : LVColor.Clear
            Rectangle {
                color: bgColor
                anchors.fill: parent
                radius: 4
                Text{
                    anchors{
                        left: parent.left
                        leftMargin: root.commonMargin
                        right: parent.right
                        rightMargin: root.commonMargin
                        verticalCenter: parent.verticalCenter
                    }
                    color: isCurItem?LVColor.White0_Text_Primary:LVColor.Grey1
                    font: LVFont.SubtitleSemibold11
                    text: "#" + modelData
                    elide: Text.ElideRight
                    verticalAlignment: Text.AlignVCenter
                    horizontalAlignment: Text.AlignLeft
                }
            }
            MouseArea{
                anchors.fill: parent
                hoverEnabled: true
                onEntered: {
                    keysListView.currentIndex = index
                }
                onReleased: {
                    root.signalClickSugKey(modelData)
                }
            }
        }
    }
}
