import QtQuick
import QtQuick.Controls
import GeneralBiz
import FusionUI
import FunctionPanel
import VECreator
import GeneralBizUI


// 路径排版
PanelSettingsGroup {
    id: root

    readonly property real rowHeight: 22
    property TCTextEditStyleSettingSubViewModel baseViewModel: null
    property int editMode : baseViewModel.typeSettingPathEditMode
    // readonly property real valueLeftMargin: CAPCUT ? 68 : 56

    width: parent.width
    title: i18n.tr("text_path_layout")
    useReset: checked
    useKeyFrame: true
    checked: baseViewModel.pathTypesettingChecked
    enabled: baseViewModel.pathTypesettingEnabled

    // isMix: baseViewModel.isCurveCheckedMixed
    dataHeight: column.height
    collapsed: checked ? false : true
    keyFrameEnabled: false
    titleTextLeftMargin: 4

    // // 隐藏全部的菜单
    // function hideAllPopup() {
    // }
    //
    // Component.onCompleted: {}
    onCheckBtnClicked: {
        baseViewModel.pathTypesettingChecked = !baseViewModel.pathTypesettingChecked;
    }

    onVisibleChanged: {
        baseViewModel.viewVisibleChanged(false);
    }

    onResetBtnClicked: {
        baseViewModel.resetTypeSettingPath();
    }

    Connections {
        target: baseViewModel
        function onTypeSettingPathEditModeChanged() {
            var newValue = baseViewModel.typeSettingPathEditMode;
            if (newValue !== normalPen.editMode) {
                var selected = (baseViewModel.typeSettingPathEditMode == 1);
                normalPen.isSelected = selected;
            }
        }
    }

    Column {
        id: column

        width: parent.width
        y: parent.dataY

        Row {
            id: curveStyleItem
            height: 78
            width: parent.width
            spacing: 16
            component CurveStyleCellItem: Rectangle {
                id: curveStyleCellItem
                property real borderWidth: 1.5
                property url imageSource: ""
                property bool isSelected: false
                property bool enabled: false
                property int editMode: 1
                    signal itemClicked

                color: LVColor.Fill_Background_Level5
                opacity: enabled ? (isSelected? 1:0.3) : 0.3
                height: 62
                width: 62
                radius: 8
                border {
                    color: LVColor.Brand_Primary_Default
                    width: curveStyleCellItem.isSelected ? curveStyleCellItem.borderWidth : 0
                }
                Image {
                    anchors.centerIn: parent
                    asynchronous: true
                    source: imageSource
                    width: 62
                    height: 62
                    sourceSize: Qt.size(width, height)
                }
                MouseArea {
                    anchors.fill: parent
                    enabled: curveStyleCellItem.enabled
                    onClicked: {
                        curveStyleCellItem.isSelected = !curveStyleCellItem.isSelected;
                        baseViewModel.acceptTypeSettingPathEditMode(curveStyleCellItem.isSelected ? curveStyleCellItem.editMode : 0);
                        itemClicked();
                    }
                }
            }
            CurveStyleCellItem {
                id: normalPen
                enabled: root.checked
                editMode: 1
                isSelected: root.baseViewModel.typeSettingPathEditMode == 1
                imageSource: "qrc:/FunctionPanel/resources/Text/Align/anchor-one.svg"
                anchors.verticalCenter: parent.verticalCenter
                border.width: isSelected ? borderWidth : 0
            }
        }
    }
}
