5import QtQml.Models
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI
import MaterialPanel
import FunctionPanel
import Player
import Purchase

import VECreator
import GeneralBizUI
PanelSettingsGroup {
    id: group

    property alias groupModel: rp.model
    property alias showFaceModeSelector: faceModeSelector.visible
    property int groupId: -1

    function updateChecked(){
        checked = viewModel.IsEffectGroupChecked(groupId)
    }

    checked : viewModel.IsEffectGroupChecked(groupId)
    //title: ""
    collapsed: false
    useReset: true
    useKeyFrame: false
    alignKeyFrame: false
    dataHeight: contentColumn.implicitHeight
    onResetBtnClicked: {
        viewModel.ResetEffectGroup(groupId)
    }

    onCheckBtnClicked: {
        viewModel.SetEffectGroupChecked(groupId, !checked)
    }

    Component.onCompleted: {
        viewModel.effectGroupCheckedChanged.connect(updateChecked);

        root.syncFaceModelIndex.connect(function(){
            faceModeSelector.comboxIndex = root.faceModeIndex
        })
    }

    Column {
        id: contentColumn
        y: parent.dataY
        spacing: root.sliderSpacing
        width: parent.width
        enabled: parent.checked

        // 人脸模式
        Item {
            id: faceModeSelector

            property alias comboxIndex: comboxFaceMode.selectedIndex
                            
            height: comboxFaceMode.visible ? comboxFaceMode.height : 0
            width: parent.width
            VEComboBox {
                id: comboxFaceMode

                items: viewModel.faceModeList
                
                visible: !viewModel.newUI
                height: root.rowHeight

                anchors.verticalCenter: parent.verticalCenter
                anchors.left: parent.left
                //anchors.leftMargin: 4
                anchors.right: parent.right
                anchors.rightMargin: 4

                opacity: enabled ? 1 : 0.6
                //selectedIndex: root.faceModeIndex
                onSelectIndexChanged : {
                    viewModel.SetFaceModeTypeIndex(selectedIndex)
                }

                enabled: viewModel.beautyGroupEnabled && !viewModel.isMultiSelect
                showConstantText: viewModel.isMultiSelect
                constantText: VECContext.copywritingABTest() ? i18n.tr("pc_new_group"):i18n.tr("pc_global_mode")
            }
            Connections{
                target: root
                function onHideAllPopup(){
                    comboxFaceMode.closePopup()
                }
            }
        }

        Repeater {
            id: rp
            delegate: effectItemDelegate
        }
    }
}
