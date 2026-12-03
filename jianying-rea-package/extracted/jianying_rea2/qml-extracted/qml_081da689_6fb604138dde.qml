P/**************************************************************************
 *   @fileName      LicenseDialog.qml
 *   @projectName   GeneralBizUI
 *   @date          2024-02-28
 *   @author        huangzengtao
 *   @brief         License Dialog
 *   @copyright     Copyright © 2024 Bytedance All rights reserved.
 **************************************************************************/
import QtQuick
import QtQuick.Controls
import FusionUI
import GeneralBizUI

LVModalDialog {
    property LicenseDialogViewModel viewModel

    fixedWidth: 480
    fixedHeight: 500
    resizable: false
    showMinBtn: false
    showCloseBtn: true
    color: LVColor.Black0
    closeOnCtrlW: false
    title: viewModel.title

    onClosing: {
        viewModel.close();
    }

    LVWindow.TitleBar {
        id: titleBar
    }

    Item {
        anchors.fill: parent
        anchors.topMargin: titleBar.height
        
        // 条款页
        LicensePage {
            anchors.centerIn: parent
            pageViewModel: viewModel.pageViewModel
        }
    }
}
