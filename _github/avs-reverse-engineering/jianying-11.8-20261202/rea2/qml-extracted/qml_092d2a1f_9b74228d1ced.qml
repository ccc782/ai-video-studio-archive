P/**************************************************************************
*   @fileName      SimpleDebugDialog.qml
*   @projectName   CapCut
*   @date          2023.02.27
*   @author        linyang.yl
*   @brief         海外线上版本中只显示DID和UID的简易调试弹窗
*   @copyright     Copyright © 2023 Bytedance All rights reserved.
**************************************************************************/
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Dialogs

import GeneralBiz
import FunctionPanel
import FusionUI

import HomeScene
import VECreator
LVWindow {
    id: root
    property SimpleDebugDialogViewModel debugViewModel: viewModel
    property var p: debugViewModel?.infoMap ?? null
    property var viewModel: null

    deleteOnClose: false
    fixedHeight: content.implicitHeight + content.topMargin
    fixedWidth: 344
    objectName: "Debug"
    resizable: false
    showMinBtn: false

    onClosing: {
        if (viewModel) {
            viewModel.close();
        }
    }

    DebugInfoContent {
        id: content
        anchors {
            left: parent.left
            leftMargin: 16
            right: parent.right
            rightMargin: 16
            top: parent.top
            topMargin: 36 + 18
        }
    }

    component DebugInfoContent: ColumnLayout {
        DebugSettingsGroup {
            // title: i18n.tr("pc_basic_info") --> 这个key的多语言不全，先去掉文案
            title: ""
            dataY: 0
            useSummary: false
            collapsible: false
            DebugRowItem {
                firstColumnText: "DID"
                secondColumnText: p?.did ?? ""
            }
            DebugRowItem {
                firstColumnText: "UID"
                secondColumnText: p?.uid ?? ""
                visible: p ? p.uid !== '0' : false
            }
        }
        LVButton {
            text: "Load user draft"
            visible: debugViewModel.feedbackToolEnabled
            QtObject {
                id: fileDialogDelegate
                property var fileDialog: null

                function openFileDialog() {
                    if (fileDialogDelegate.fileDialog === null) {
                        fileDialogDelegate.fileDialog = fileDialogComponent.createObject(root)
                    }

                    if (fileDialogDelegate.fileDialog === null) {
                        console.log("ERROR! Create fileDialog failed!")
                    } else {
                        fileDialogDelegate.fileDialog.title = "select user draft zip"
                        fileDialogDelegate.fileDialog.nameFilters = "*.zip"
                        fileDialogDelegate.fileDialog.delegate = fileDialogDelegate
                        fileDialogDelegate.fileDialog.open()
                    }
                }

                function onAcceptFunc(fileUrl) {
                    let newPath = VEUtils.toLocalFilePath(fileUrl)
                    debugViewModel.loadFeedbackDraft(newPath)
                }
            }
            onClicked: {
                fileDialogDelegate.openFileDialog()
            }
            Component {
                id: fileDialogComponent
                FileDialog {
                    property var delegate: null
                    onAccepted: {
                        delegate.onAcceptFunc(selectedFile)
                    }
                }
            }
        }
    }

    // Copied from DebugDialog.qml
    // 这里不考虑代码复用的原因是构建机上可能不会去编译 VECreator/Debug 目录
    component DebugSettingsGroup: PanelSettingsGroup {
        default property alias items: column.children

        Layout.fillWidth: true
        collapsed: false
        dataHeight: column.implicitHeight
        implicitHeight: height
        useCheck: false
        useKeyFrame: false
        useSummary: true

        ColumnLayout {
            id: column
            spacing: 10
            width: parent.width
            y: parent.dataY
        }
    }
    component DebugRowItem: DebugRowContainer {
        id: root

        property string secondColumnText: ""

        TextInput {
            Layout.fillWidth: true
            Layout.preferredHeight: contentHeight
            color:  LVColor.White0
            font: LVFont.ButtonSemibold11
            horizontalAlignment: Text.AlignLeft
            readOnly: true
            selectByMouse: true
            text: root.secondColumnText
            verticalAlignment: Text.AlignVCenter
            wrapMode: TextInput.Wrap
        }
    }
    component DebugRowContainer: RowLayout {
        id: root

        property string firstColumnText: ""
        property real firstColumnWidth: 100
        property color headerTextColor: LVColor.Text_Primary
        property real lineHeight: 22

        spacing: 4

        Text {
            Layout.preferredHeight: Math.max(root.lineHeight, contentHeight)
            Layout.preferredWidth: root.firstColumnWidth
            color: root.headerTextColor
            font: LVFont.ButtonRegular11
            horizontalAlignment: Text.AlignLeft
            text: root.firstColumnText
            verticalAlignment: Text.AlignVCenter
            wrapMode: Text.Wrap
        }
    }
}
