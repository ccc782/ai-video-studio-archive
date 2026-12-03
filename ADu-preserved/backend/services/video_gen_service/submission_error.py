"""A definitive refusal to create a video task, distinct from a lost receipt."""


class VideoSubmissionRejected(RuntimeError):
    def __init__(self, status: int, *, real_person_input: bool = False):
        self.status = status
        self.failure_code = 'video_submission_rejected'
        # Persist only our own explanation, never a provider response containing URLs.
        self.public_detail = (
            f'参考图片或视频未通过服务的真人素材检查（HTTP {status}），未创建生成任务。'
            if real_person_input else f'服务拒绝了本次请求（HTTP {status}），未创建生成任务。'
        )
        super().__init__(self.public_detail)
