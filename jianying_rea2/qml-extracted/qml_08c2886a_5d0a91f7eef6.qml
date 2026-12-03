Limport QtQuick
import FusionUI
import MaterialPanel

import VECreator
import FunctionPanel
Rectangle {
    id: root

    anchors.fill: parent
    color: LVColor.Clear

    property AICloneToneEmptyViewModel viewModel
    property int reason: viewModel?.emptyReason ?? 0

    // Not Login or Empty
    Rectangle {
        visible: reason == 0 || reason == 3
        anchors.fill: parent
        color: LVColor.Clear

        Text {
            text: {
                let desc = reason == 0 ? i18n.tr("pc_voice_clone_sign_in") : ((viewModel && viewModel.getIsSingingType())? i18n.tr("pc_voice_clone_sing_first_page") : i18n.tr("pc_voice_clone_record_own"))
                let linkLeft = " <a href='#' style='text-decoration:none;color:#00C1CD'>"
                let link = reason == 0 ? i18n.tr("pc_click_sign") : i18n.tr("pc_voice_clone_click")
                let linkRight = "</a>"
                let linkPart = linkLeft + link + linkRight
                return desc.arg(linkPart)
            }
            
            wrapMode: Text.Wrap
            elide: Text.ElideRight
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter

            anchors.centerIn: parent
            width: parent.width - 24
            height: parent.height

            color: LVColor.Text_Primary
            font: LVFont.OverlineRegular10
            linkColor: LVColor.Brand_Primary_Default
            textFormat: Text.RichText
            onLinkActivated: {
                viewModel.onClick()
            }
        }
    }

    // Loading or Load Error
    LoadTipPanel {
        visible: reason == 1 || reason == 2
        anchors.fill: parent
        isLoading: reason == 1
        onSignalRetry: {
            viewModel.onClick()
        }
    }

    // Border
    QUIShapeRectangle {
        anchors.fill: parent
        radius: 8
        color: LVColor.Alpha2W_White_002
        borderWidth: 1
        borderColor: LVColor.Alpha10W_White_01
        borderStyle: Qt.DashLine
        dashPattern: [1, 2]
    }
}
