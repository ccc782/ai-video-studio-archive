simport QtQuick
import QtQuick.Controls
import GeneralBiz
import MaterialPanel
import GeneralBizUI
import FusionUI

import VECreator
import TextEditor


// “新建文本”的网格列表中的单个元素
ResourceInfoView {
    id: root
    radius: 8
    property TextEditorLocalTextInfoViewModel viewModel : null
    property bool isOpenContentBG: true
    baseViewModel: viewModel

    property bool selected: baseViewModel ? baseViewModel.selected : false

    contentView: Item {
        anchors.fill: parent
        
        Rectangle {
            id: bg
            color: "#242424" //contentBGColor
            anchors.fill: parent
            radius: root.radius
            visible: baseViewModel ? (baseViewModel.textFrameEnable && root.isOpenContentBG) : false
        }

        Text {
            id: titleLabel
            text: (baseViewModel && baseViewModel.textFrameEnable) ? i18n.tr("pc_text_default") : (i18n.tr("default_text"))
            font: LVFont.SubtitleRegular12
            color: 'white'
            wrapMode: Text.Wrap
            elide: Text.ElideRight
            verticalAlignment: Text.AlignVCenter
            horizontalAlignment: Text.AlignHCenter
            anchors.fill: parent
            anchors.margins: 4
        }
    }
    onViewModelChanged: {
        if (viewModel) viewModel.qmlInit()
    }
}
