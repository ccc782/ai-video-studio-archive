[import QtQml
import VECreator
import GeneralBiz
import FusionUI
import HomeScene
import account_service

HomePageCommonButton {
    property HomePageLocalDraftViewModel viewModel: null
    property TrackingReportHelper trackingReportHelper: TrackingReportHelper{}
    property string colorModeSvgProvider: "image://modecolor/"
    property bool isNewUI: HomePageViewModel.homepageNewCreateAreaUIEnable

    property string buttonStatus: {
        if (AccountQmlContext.isLogin && CloudAutoBackupManager.settings.uploadDrafts) {
            if (CloudAutoBackupManager.isSpaceNotEnough) {
                return "paused";
            } else {
                return "open";
            }
        } else {
            return "close";
        }
    }
    iconUrl: {
        let state = 'off';// on/off/err
        if (buttonStatus == "open") {
            state = isNewUI ? "on_new":"on";
        } else if (buttonStatus == "paused") {
            state = isNewUI ? "err_new":"err";
        } else if (buttonStatus == "close") {
            state = isNewUI ? "off_new":"off";
        }
        return colorModeSvgProvider + `qrc:/HomeScene/resources/auto_upload_${state}.svg`
    }
    text: i18n.tr("pc_sync_projects")
    textColor: {
        if (buttonStatus == "paused") {
            return isNewUI ? "#EA3223" : LVColor.Track_VmRed
        } else {
            return isNewUI ? "#E0E0E0" : LVColor.White0
        }
    }
    Timer {
        id: hoverTimer
        interval: 300
        repeat: false
        onTriggered: {
            let point = parent.mapToGlobal(0, 0);
            if (viewModel) {
                viewModel.openAutoUploadWindow(Qt.rect(point.x, point.y, width, height))
            }
        }
    }

    onVisibleChanged: {
        if (visible) {
            trackingReportHelper.invokeReport(
                "cloud_home_auto_backup",
                JSON.stringify({
                    action_type: "enhance_show",
                    button_status: buttonStatus,
                }));
        }
    }
    onClicked: {
        trackingReportHelper.invokeReport(
            "cloud_home_auto_backup",
            JSON.stringify({
                action_type: "enhance_click",
                button_status: buttonStatus,
            }));
        let point = parent.mapToGlobal(x, y);
        viewModel.openAutoUploadWindow(Qt.rect(point.x, point.y, width, height))
    }
    onContainsMouseChanged: {
        if (containsMouse) {
            if (!isNewUI) {
                let point = parent.mapToGlobal(x, y);
                viewModel.openAutoUploadWindow(Qt.rect(point.x, point.y, width, height))
                return
            }
            hoverTimer.restart()
        } else {
            hoverTimer.stop()
            HomePageViewModel.exitAutoUploadButtonArea()
        }
    }
}
