dimport QtQuick
import GeneralBizUI
import FusionUI
import QtQuick.Controls
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import QtQuick.Layouts
import account_service
import Purchase
import VipBiz

Item {
    id: root
    property string contentText: ""
    property string contentTextColor: "#000000"
    property string contentBgColor: "#FAFAFA"
    property string tagIcon: ""
    property var endTime: 0
    property string endTimeText: ""

    width: contentlayout.width
    height: 20

    function stopPlay() {
        if(countTimer.needRun && countTimer.running) {
            countTimer.stop()
        }
    }

    function startPlay() {
        if(countTimer.needRun && !countTimer.running) {
            root.endTimeText = countNow()
            countTimer.restart()
        }
    }

    function checkValid(startTime, endTime) {
        let now = Date.now()
        return startTime < now && now < endTime
    }

    function padZero(num) {
        // 确保数字有效，转换为整数后补0（小于10则前面加0）
        return Math.max(0, Math.floor(Number(num) || 0)).toString().padStart(2, '0');
    }

    function countNow() {
        let timeDiff = endTime - Date.now()

        const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((timeDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((timeDiff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((timeDiff % (1000 * 60)) / 1000);

        const timeParts = [];
        if (days > 0) {
            timeParts.push(days + "天");
        }

        const paddedHours = padZero(hours);
        timeParts.push(`${paddedHours}小时`);
        const paddedMinutes = padZero(minutes);
        timeParts.push(`${paddedMinutes}分钟`);
        const paddedSeconds = padZero(seconds);
        timeParts.push(`${paddedSeconds}秒`);

        return ' ' + timeParts.join(' ');
    }

    onEndTimeChanged: {
        root.endTimeText = countNow()
        if(endTime > 0) {
            countTimer.needRun = true
            countTimer.restart()
        } else {
            countTimer.needRun = false
            countTimer.stop()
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


    VimoColorBgRect {
        id: bgColor
        width: contentlayout.width
        height: parent.height
        radius: 4
        bgColor: root.contentBgColor
    }

    RowLayout {
        id: contentlayout
        width: implicitWidth
        height: parent.height
        spacing: 0

        Item {
            Layout.preferredWidth: 5
        }

        VimoImage {
            Layout.preferredWidth: 10
            Layout.preferredHeight: 10
            Layout.alignment: Qt.AlignVCenter
            staticImg: root.tagIcon
            visible: root.tagIcon.length > 0
        }

        Item {
            Layout.preferredWidth: 2
            visible: root.tagIcon.length > 0
        }

        VimoColorText {
            text: root.contentText + root.endTimeText
            vimoTextColor: root.contentTextColor
            font: LVFont.SubtitleSemibold11
            Layout.fillHeight: true
            Layout.preferredWidth: implicitWidth
            verticalAlignment: Text.AlignVCenter
        }

        Item {
            Layout.preferredWidth: 5
        }
    }
}