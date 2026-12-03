
-import QtQuick
import GeneralBizUI
import FusionUI
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import QtQuick.Layouts
import account_service
import Purchase

Item {
    id: root
    property var endTime: 0
    property string endTimeText: ""

    height: vipCountText.height

    function padZero(num) {
        // 确保数字有效，转换为整数后补0（小于10则前面加0）
        return Math.max(0, Math.floor(Number(num) || 0)).toString().padStart(2, '0');
    }

    function tranColorText(text) {
        return `<b><font color="#7AE5F5" size="4">${text}</font></b>`
    }

    function countNow() {
        let timeDiff = endTime - Date.now()

        const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);

        const timeParts = [];
        if (days > 0) {
            const paddedDays = padZero(days);
            let daysText = tranColorText(paddedDays)
            timeParts.push(`${daysText} 天`);
        }
        const paddedHours = padZero(hours);
        let hoursText = tranColorText(paddedHours)
        timeParts.push(`${hoursText} 时`);

        const paddedMinutes = padZero(minutes);
        let minutesText = tranColorText(paddedMinutes)
        timeParts.push(`${minutesText} 分`);

        const paddedSeconds = padZero(seconds);
        let secondsText = tranColorText(paddedSeconds)
        timeParts.push(`${secondsText} 秒`);

        return timeParts.join(' ');
    }

    onEndTimeChanged: {
        if(root.endTime <= 0) {
            countTimer.stop()
        } else {
            root.endTimeText = countNow()
            countTimer.restart()
        }
    }

    Timer {
        id: countTimer
        property bool needRun: false
        interval: 1000
        repeat: true
        running: false
        onTriggered: {
            root.endTimeText = countNow()
        }
    }

    Text {
        id: vipCountText
        color: "#FFFFFF"
        font: LVFont.SubtitleRegular11
        text: "会员到期仅剩 " + root.endTimeText
        width: parent.width
        height: 20 * lineCount
        wrapMode: Text.WordWrap
        horizontalAlignment: Text.AlignHCenter
        verticalAlignment: Text.AlignVCenter
        textFormat: Text.RichText
    }
}