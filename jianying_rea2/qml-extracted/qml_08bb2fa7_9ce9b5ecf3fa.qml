Zimport FusionUI
import FunctionPanel
import Qt5Compat.GraphicalEffects
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import VECreator
import GeneralBizUI
import MaterialPanel
import Player
import VipBiz

PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: AiVideoAssertBaseViewModel{}
    property bool unsupported: viewModel.isUnsupported
    embeddedControlBarView: aiVideoAssertSettingView.controlBarContainer

    Component.onCompleted: {
        viewModel.addSubViewModel(aiVideoAssertSettingView.viewModel)
    }

    Item {
        anchors.fill: parent
        visible: root.unsupported

        Image {
            id: multiImg
            smooth: true
            asynchronous: true
            width: 40
            height: 40
            sourceSize: Qt.size(width * 2, height * 2)
            source: "qrc:/FunctionPanel/resources/unsupport_ai_generate_method.svg"
            anchors.centerIn: parent
        }

        Label {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.top: multiImg.bottom
            anchors.topMargin: 4
            text: i18n.tr("pc_multimodal_gen_material_mode_error");
            color: LVColor.Grey1
            font: LVFont.ButtonRegular11
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.Wrap
        }
    }

    AiVideoAssertSettingPanelView {
        id: aiVideoAssertSettingView
        anchors.fill: parent
        visible: !root.unsupported
        controlBarVisible: !root.unsupported
    }
}
