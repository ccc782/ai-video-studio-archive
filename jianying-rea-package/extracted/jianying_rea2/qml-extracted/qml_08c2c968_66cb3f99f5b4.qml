aimport FusionUI
import MaterialPanel
import QtQuick
import FunctionPanel
import QtQuick.Layouts
import GeneralBizUI

ColumnLayout {
    id: loadingViewRoot
    property AICloneToneAddDialogViewModel viewModel

    width: parent.width
    height: 140

    Image {
        Layout.preferredWidth: 92
        Layout.preferredHeight: 92
        Layout.alignment: Qt.AlignHCenter
        source: "qrc:/FunctionPanel/resources/Text/AICloneTone/LoadingBg.svg"

        AnimatedImage {
            anchors.centerIn: parent
            width: 44
            height: 44
            asynchronous: AbTestConfigSettings.enableAnimatedImageAsync
            source: "qrc:/MaterialPanel/resource/Text/loading_animation.webp"
        }
    }

    Text {
        Layout.fillWidth: true
        Layout.preferredHeight: 24
        Layout.topMargin: -15
        Layout.bottomMargin: 12

        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: Text.AlignHCenter
        elide: Text.ElideRight
        text: viewModel.processTitle.arg(viewModel.cloneProgress) + "%"
        font: LVFont.H6Headline14
        color: LVColor.Text_Inverted
    }

    Text {
        Layout.fillWidth: true
        Layout.preferredHeight: 24
        Layout.topMargin: -15
        Layout.bottomMargin: 12

        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: Text.AlignHCenter
        elide: Text.ElideRight
        text: viewModel.processSubTitle.arg(viewModel.cloneProgress) + "%"
        font: LVFont.SubtitleSemibold11
        color: LVColor.Text_Secondary
    }
    
    LVButton {
        Layout.preferredWidth: 72
        Layout.preferredHeight: 24
        Layout.alignment: Qt.AlignHCenter | Qt.AlignBottom

        text: i18n.tr("cancel")

        onClicked: {
            viewModel.cancelCloneTask()
        }
    }
}