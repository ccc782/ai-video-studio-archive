
5import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import FunctionPanel
import VECreator

import GeneralBizUI
VEFlickable {
    id: root
    readonly property real rowSpacing: 16
    property TCDraftInspectorTextHighlightViewModel baseViewModel: null
    clip: true
    flickableDirection: Flickable.VerticalFlick
    boundsBehavior: Flickable.StopAtBounds
    contentHeight: highlighStyleUnbound.height + root.rowSpacing + highlighEditColumn.height
    
    function resetTarget() {
        var keywordViewModel = root.baseViewModel.keywordStyleViewModel().handler().keywordViewModel
        // 恢复样式绑定
        keywordViewModel.updateUnboundStyle(QmlUnboundStyle.Type.kALL, QmlUnboundStyle.State.kUNCHECKED)
        // 重置强调样式
        if (keywordViewModel.listItems.length > 5) {
            var emphasizeModel = keywordViewModel.listItems[5]
            var emphasizeType = emphasizeModel.subItems[0]
            if (emphasizeType.value != 0) {
                keywordViewModel.updateItem(emphasizeType, 0, true)
            }
        }
    }

    Component.onCompleted: {
        root.baseViewModel.onReady()
    }
    
    Item {
        anchors.fill: parent
        anchors.rightMargin: 12

        /// 关键词样式解绑控件
        TCUnboundComboBox {
            id: highlighStyleUnbound
            
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            
            labelName: i18n.tr("pc_subtitle_template_text_keyword_unbundle")
            comboBoxTitle: i18n.tr("pc_text_template_unselected")
            
            viewModel: root.baseViewModel.keywordStyleViewModel().handler().keywordViewModel
        }
        
        /// 关键词样式
        TCTextStyleEditColumn {
            id: highlighEditColumn
            
            anchors.top: highlighStyleUnbound.bottom
            anchors.topMargin: root.rowSpacing
            anchors.left: parent.left
            anchors.right: parent.right
            
            viewModel: root.baseViewModel.keywordStyleViewModel().handler().keywordViewModel
            flowerViewModel: root.baseViewModel.keywordStyleViewModel().handler().flowerViewModel

            onViewModelChanged: {
                if (highlighEditColumn.viewModel) {
                    highlighEditColumn.viewModel.resetVESpinComboBoxViewModel()
                }
            }
        }
    }
}
