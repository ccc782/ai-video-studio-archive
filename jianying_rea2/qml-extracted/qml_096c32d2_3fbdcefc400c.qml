import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Window
import GeneralBiz
import Export
import FusionUI
import HomeScene
import SceneManager

import VECreator
import GeneralBizUI
Item {
    id: root

    required property var helper
    
    property TCMainWindowViewModel viewModel : TCMainWindowViewModel {}

    Text {
        anchors.centerIn: parent
        color:  LVColor.White0
        font: LVFont.ButtonSemibold11

        text: viewModel.title
    }
    
    VEShellButton {
        id: exportButton
        visible: true
        defaultIconSource: "qrc:/VECreator/resources/windows/btn_export.svg"
        hoverEnabled: true
        title: i18n.tr("release_post_pc")
        type: VECType.VEShellButton_primary

        onClicked: {
            viewModel.onExport()
        }

        anchors {
            right: parent.right
            rightMargin: LVSystemInfo.isWin ? 20 : 10
            verticalCenter: parent.verticalCenter
        }
    }
}
