(import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel
import VECreator
import Purchase
import FusionUI

import GeneralBizUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: TCDraftInspectorTextBaseViewModel{}

    TCStyleSettingSubView {
        id: basicTextStyleSettingView
        visible: true

        anchors {
            left: parent.left
            leftMargin: 12
            top: parent.top
            topMargin: 12
            right: parent.right
            rightMargin: 12
            bottom: parent.bottom
            bottomMargin: 12
        }
    }

    Component.onCompleted: {
        basicTextStyleSettingView.baseViewModel = viewModel.handler();
    }
}
