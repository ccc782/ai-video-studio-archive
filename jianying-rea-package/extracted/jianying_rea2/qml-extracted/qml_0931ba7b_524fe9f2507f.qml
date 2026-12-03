Aimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FusionUI
import HomeScene

import VECreator
import WebReview
import account_service
QUIShapeRectangle {
    id: root
    anchors.fill: parent

    property HomePageTeamTabViewModel tabViewModel: null

    onTabViewModelChanged: {
        if (tabViewModel != null) {
            tabViewModel.setSubInspectorContentView(inspector)
            console.log("onTabViewModelChanged", tabViewModel == null, tabViewModel.tabListModel == null, tabViewModel.tabListModel, tabViewModel.tabListModel.rowCount())
        }
    }

    QUIShapeRectangle {
        id: inspector
        visible: tabViewModel.tabCount > 0
        anchors.fill: parent
    }

    QUIShapeRectangle {
        id: emptyPage
        visible: !inspector.visible
        height: 152
        anchors.centerIn: parent

        ListDataEmptyPage {
            height: 124
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 38
            text: i18n.tr("pc_cloud_team_join_cor_none")
            textItem.color: LVColor.Text_Primary
        }

        Text {
            id: info
            text: i18n.tr("pc_cloud_ques_admin")
            color: LVColor.Grey1
            font: LVFont.SubtitleRegular12
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            wrapMode: Text.WordWrap
            horizontalAlignment: Text.AlignHCenter
        }
    }
}
