Wimport QtQuick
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
    property string managerList: ""

    QUIShapeRectangle {
        id: emptyPage
        height: 152
        anchors.centerIn: parent

        ListDataEmptyPage {
            height: 124
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 38
            text: i18n.tr("pc_cloud_member_pri_unavailable")
            textItem.color: LVColor.Text_Primary
        }

        Text {
            id: info
            text: i18n.tr("pc_cloud_ques_admin") + " " + managerList
            color: LVColor.Grey1
            font: LVFont.SubtitleRegular12
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            wrapMode: Text.WordWrap
            horizontalAlignment: Text.AlignHCenter
        }
    }
}
