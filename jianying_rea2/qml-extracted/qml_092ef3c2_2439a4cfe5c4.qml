Wimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview
Item {
    id: root
    property JiMengAssetHeaderViewModel viewModel: null
    property JiMengAssetCategoryViewModel categoryViewModel: null

    property string categorySize: viewModel ? viewModel.cardCategorySize : "0"
    property bool cardExpanded: viewModel ? viewModel.cardExpanded : "0"
    property string cardHeaderText: viewModel ? viewModel.cardHeaderText : ""
    //根据categoryview动态判断页面的宽度和展示配置下，是否还有更多的item需要被展示
    property bool hasMoreFolded: viewModel ? viewModel.hasMoreFolded : false

    function updateExpandState(expand){
        if(viewModel != null) {
            viewModel.cardExpanded = expand
            if(categoryViewModel != null){
                categoryViewModel.cardHeaderExpandChanged(viewModel.cardSectionName, expand)
            }
        }
    }

    width: 712
    height: 14

    RowLayout{
        anchors.fill: parent
        spacing: 8

        Text {
            id: entryTypeText
            text: viewModel ? i18n.tr(cardHeaderText): "Cell"
            color: LVColor.Grey3
            font: LVFont.ButtonRegular11
            Layout.preferredWidth: implicitWidth
            Layout.fillHeight: true
        }

        Rectangle {
            id: separator
            color: LVColor.Line_level3
            Layout.fillWidth: true
            Layout.preferredHeight: 1
            Layout.alignment: Qt.AlignVCenter
        }

        Item{
            Layout.preferredWidth: expandBtn.visible ? expandBtn.implicitWidth : (unexpandBtn.visible ? unexpandBtn.implicitWidth : 0)
            Layout.fillHeight: true
            Text {
                id: expandBtn
                visible: !cardExpanded && hasMoreFolded
                text: i18n.tr("pc_cloud_show_all").arg(categorySize)
                color: LVColor.Grey3
                font.pixelSize: 10
                height: implicitHeight
                width: implicitWidth
                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        updateExpandState(true)
                    }
                }
            }

            Text {
                id: unexpandBtn
                visible: cardExpanded && hasMoreFolded
                text: i18n.tr("collapse")
                color: LVColor.Grey3
                font.pixelSize: 10
                height: implicitHeight
                width: implicitWidth
                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        updateExpandState(false)
                    }
                }
            }
        }
    }
}
