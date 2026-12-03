nimport QtQuick
import QtQuick.Controls
import GeneralBiz
import TimeLine

import VECreator
import FusionUI
MainTimeLineSegment {
    id: root
    backgroundColor: "#6b7bc9"

    viewModel: MainTimeLineSegmentPluginEffectViewModel{}

    Component.onCompleted: {
        viewModel.componentCompleted();
    }

    Text {
        id: effectName
        text: viewModel ? viewModel.contentText : ""
        anchors {
            verticalCenter: parent.verticalCenter
            verticalCenterOffset: -1
        }
        font: LVFont.OverlineRegular10
        color: LVColor.Text_Primary
    }
}
