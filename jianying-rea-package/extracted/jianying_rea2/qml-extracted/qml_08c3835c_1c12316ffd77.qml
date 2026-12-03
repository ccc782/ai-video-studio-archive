6import QtQml.Models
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

    property var viewModel: DraftInspectorTextTtsViewModel{}
    
    property bool isTextTemplate: false

    TextReadingSettingView {
        id: textTtsSettingView

        anchors.fill: parent
    }

    Component.onCompleted: {
        textTtsSettingView.baseViewModel = viewModel.handler(isTextTemplate)
    }
}
