*import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import GeneralBiz
import FunctionPanel

import VECreator
import Purchase
import FusionUI
PanelSettingCommonViewContentItem {
    id: root

    property var viewModel: DraftInspectorTextBaseViewModel{}
    
    property bool isTextTemplate: false

    EditSettingView {
        id: editSettingView

        anchors.fill: parent
    }

    Component.onCompleted: {
        editSettingView.baseViewModel = viewModel.handler(isTextTemplate)
    }
}
